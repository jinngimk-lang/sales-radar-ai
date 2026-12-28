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
        for params in [{"role": "owner"}, {"video": "maybe"}, {"kind": "private"}]:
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
            set(parameters), {"role", "video", "kind", "q", "topic", "page"}
        )
        self.assertEqual(set(filters), set(parameters))
        for k in ("role", "kind"):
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
