"""Test anonymous discovery. Optional database checks use a session-local temp table."""

import os
import unittest
from contextlib import nullcontext
from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from api import radar

api = TestClient(radar.app)
path = "/api/trade/feed"


@patch.dict(os.environ, TRADE_DATABASE_URL="offline-test-only")
class FeedContract(unittest.TestCase):
    def test_invalid_filters_fail_before_accessing_storage(self):
        for params in [
            {"role": "owner"},
            {"video": "maybe"},
            {"kind": "private"},
            {"worker": "staff"},
            {"id": "not-a-public-id"},
        ]:
            with self.subTest(params=params), patch.object(radar, "connect") as db:
                response = api.get(path, params=params)
                self.assertEqual(response.status_code, 400)
                db.assert_not_called()

    def test_filters_documented_for_external_agents(self):
        import json
        from pathlib import Path

        root = Path(__file__).resolve().parents[1] / "public"
        spec = json.loads((root / "openapi.json").read_text(encoding="utf-8"))
        manifest = json.loads((root / "tako-agent.json").read_text(encoding="utf-8"))
        parameters = {
            p["name"]: p["schema"] for p in spec["paths"][path]["get"]["parameters"]
        }
        filters = manifest["discovery"]["filters"]
        self.assertEqual(
            set(parameters),
            {"role", "video", "kind", "q", "topic", "page", "worker", "id"},
        )
        self.assertEqual(set(filters), set(parameters))
        for k in ("role", "kind", "worker"):
            self.assertEqual(parameters[k]["enum"], filters[k])

    def test_empty_reason_and_privacy(self):
        with (
            patch.object(radar, "connect"),
            patch.object(radar, "gallery", return_value={"items": [], "more": False}),
        ):
            for suffix, reason in [
                ("", "no_public_posts"),
                ("?role=broker", "no_match"),
                ("?video=true", "no_match"),
                ("?kind=team", "no_match"),
                ("?worker=agent", "no_match"),
                ("?role=buyer&page=1", "end_of_results"),
            ]:
                with self.subTest(suffix=suffix):
                    self.assertEqual(
                        api.get(path + suffix).json()["emptyReason"], reason
                    )

    def test_cross_origin_read_is_limited_to_public_get(self):
        headers = {"Origin": "https://client.example", "Sec-Fetch-Site": "cross-site"}
        with (
            patch.object(radar, "connect"),
            patch.object(radar, "gallery", return_value={"items": [], "more": False}),
        ):
            public = api.get(path, headers=headers)
            self.assertEqual(public.headers.get("access-control-allow-origin"), "*")
            self.assertNotIn("access-control-allow-credentials", public.headers)
            self.assertNotIn(
                "access-control-allow-origin",
                api.post(
                    "/api/trade/gallery", headers=headers, json={"action": "list"}
                ).headers,
            )
            self.assertNotIn(
                "access-control-allow-origin",
                api.options("/api/trade/automation", headers=headers).headers,
            )


@unittest.skipUnless(
    os.getenv("TAKO_TEST_DSN"), "Set TAKO_TEST_DSN to an isolated PostgreSQL"
)
@patch.dict(os.environ, TRADE_DATABASE_URL="temp-table-test-only")
class FeedDatabase(unittest.TestCase):
    def test_filters_before_pagination_and_private_exclusion(self):
        with (
            psycopg.connect(os.environ["TAKO_TEST_DSN"]) as db,
            patch.object(radar, "connect", return_value=nullcontext(db)),
        ):
            db.execute("""CREATE TEMP TABLE radar_posts (
                id uuid, created timestamp, owner text, visible boolean, body jsonb
            ) ON COMMIT DROP""")

            def post(n, role, title, **extra):
                uid = uuid4()
                db.execute(
                    """INSERT INTO pg_temp.radar_posts VALUES
                    (%s, timestamp '2026-01-01' + %s * interval '1 hour', 'example', true, %s)""",
                    (
                        uid,
                        n,
                        Jsonb(
                            dict(
                                role=role,
                                title=title,
                                topic="物流",
                                slots=[],
                                _crew={"private": True},
                                _social={},
                                **extra,
                            )
                        ),
                    ),
                )
                return str(uid)

            selected = post(
                1, "broker", "仓库找机械臂", project={"kind": "wish"}, hasVideo=True
            )
            text = post(2, "broker", "仓库找软件")
            post(
                3,
                "broker",
                "仓库找机械臂",
                project={"kind": "wish"},
                hasVideo=True,
                _recipient="private",
            )
            for i in range(26):
                post(i + 4, "seller", "机械臂", hasVideo=True)
            for term in [
                "机械臂",
                "robotic arm",
                "brazo robótico",
                "ロボットアーム",
                "braço robótico",
                "bras robotisé",
            ]:
                result = api.get(
                    path,
                    params={
                        "role": "broker",
                        "topic": "物流",
                        "kind": "wish",
                        "video": "true",
                        "q": term,
                    },
                ).json()
                self.assertEqual([x["id"] for x in result["items"]], [selected], term)
                self.assertFalse(result["more"])
                self.assertTrue(result["items"][0]["video"].endswith("slot=demo"))
                self.assertFalse(
                    {"mine", "_crew", "_social", "_recipient"}
                    & result["items"][0].keys()
                )
            self.assertEqual(
                api.get(path + "?role=broker&video=false").json()["items"][0]["id"],
                text,
            )
            self.assertEqual(api.get(path + "?role=buyer").json()["items"], [])
            self.assertEqual(
                len(api.get(path + "?role=seller&video=true&page=1").json()["items"]), 2
            )
            listing = api.post(
                "/api/trade/gallery",
                json={"action": "list", "role": "broker", "video": True},
            ).json()
            self.assertEqual([x["id"] for x in listing["items"]], [selected])

    def test_real_openings_before_pagination_and_no_private_applicants(self):
        with (
            psycopg.connect(os.environ["TAKO_TEST_DSN"]) as db,
            patch.object(radar, "connect", return_value=nullcontext(db)),
        ):
            db.execute("""CREATE TEMP TABLE radar_posts (
                id uuid, created timestamp, owner text, visible boolean, body jsonb
            ) ON COMMIT DROP""")

            def add(*modes, hidden=False, taken=False, locked=False, declined=False):
                seats = [{"job": "Lead", "taken": True, "share": 40}]
                for mode in modes:
                    entry = {"job": "Integration", "share": 20, "taken": taken}
                    if mode:
                        entry["mode"] = mode
                    seats.append(entry)
                post = {
                    "title": "Robot arm",
                    "role": "seller",
                    "slots": [],
                    "_crew": {"private": "ignore"},
                    "project": {
                        "kind": "team",
                        "seats": seats,
                        "version": 5,
                        "locked": locked,
                        "declined": declined,
                    },
                }
                if hidden:
                    post["_recipient"] = "private"
                uid = uuid4()
                db.execute(
                    "INSERT INTO pg_temp.radar_posts VALUES (%s,clock_timestamp(),'seller',true,%s)",
                    (uid, Jsonb(post)),
                )
                return str(uid)

            any_role = add("")
            mixed = add("hybrid", "human", "agent")
            only_person = add("human")
            private = add("agent", hidden=True)
            add("agent", locked=True)
            add("agent", declined=True)
            for _ in range(27):
                add("agent", taken=True)
            for mode in ("agent", "hybrid", "human", "any"):
                response = api.get(
                    path,
                    params={
                        "worker": mode,
                        "kind": "team",
                        "role": "seller",
                        "q": "机械臂",
                    },
                )
                self.assertEqual(response.status_code, 200)
                result = response.json()
                self.assertFalse(result["more"])
                ids = {x["id"] for x in result["items"]}
                expected = {any_role, mixed}
                if mode in ("human", "any"):
                    expected.add(only_person)
                self.assertEqual(ids, expected)
                chosen = next(x for x in result["items"] if x["id"] == mixed)
                self.assertNotIn("_crew", chosen)
                self.assertEqual(
                    [r["slot"] for r in chosen["openings"]],
                    {"agent": [3], "human": [2], "hybrid": [1], "any": [1, 2, 3]}[mode],
                )
                self.assertTrue(all(r["version"] == 5 for r in chosen["openings"]))
                self.assertTrue(chosen["globalPath"].endswith(mixed))
                general = next(x for x in result["items"] if x["id"] == any_role)
                self.assertEqual(general["openings"][0]["mode"], "any")
            self.assertEqual(
                api.get(path + "?worker=agent&role=buyer").json()["emptyReason"],
                "no_match",
            )
            self.assertEqual(api.get(path).json()["items"][0]["openings"], [])
            record = api.get(path, params={"id": mixed, "worker": "human"}).json()
            self.assertEqual([row["id"] for row in record["items"]], [mixed])
            self.assertEqual(record["items"][0]["openings"][0]["slot"], 2)
            unknown = api.get(path, params={"id": str(uuid4())}).json()
            self.assertEqual(unknown["emptyReason"], "no_match")
            self.assertEqual(api.get(path, params={"id": private}).json(), unknown)
            db.execute(
                "UPDATE pg_temp.radar_posts SET visible=false WHERE id=%s", (mixed,)
            )
            self.assertEqual(api.get(path, params={"id": mixed}).json(), unknown)
