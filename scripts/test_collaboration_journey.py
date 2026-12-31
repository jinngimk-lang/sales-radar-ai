"""Run against TAKO_TEST_DSN. All business data stays in session-local tables."""

import os
from contextlib import contextmanager
from pathlib import Path
from unittest import TestCase, skipUnless
from unittest.mock import patch

import psycopg
from fastapi.testclient import TestClient

from api import radar
from scripts.test_views import photo

ROOT = Path(__file__).resolve().parents[1]
AUTHOR, CHANNEL, OTHER = ("a" * 64, "b" * 64, "c" * 64)
CARD = {
    "product": "仓库核单",
    "role": "seller",
    "byline": "开发者",
    "title": "单位核对",
    "description": "按箱或按件",
}
APPLICATION = {
    "name": "开发者",
    "slot": 1,
    "resume": "演示脚本",
    "proposal": "先验证再谈分成",
}


@skipUnless(os.getenv("TAKO_TEST_DSN"), "Set TAKO_TEST_DSN to an isolated PostgreSQL")
class CollaborationJourney(TestCase):
    def setUp(self):
        db = psycopg.connect(os.environ["TAKO_TEST_DSN"], autocommit=True)
        self.addCleanup(db.close)
        db.execute("SET search_path TO pg_temp, pg_catalog")
        for source in ["trade/rooms.sql", "radar_api/gallery.sql"]:
            lines = (ROOT / source).read_text(encoding="utf-8").splitlines()
            ddl = "\n".join(
                line for line in lines if not line.lstrip().startswith("--")
            )
            for statement in ddl.split(";"):
                if statement.strip().startswith("CREATE TABLE"):
                    db.execute(
                        statement.replace("CREATE TABLE", "CREATE TEMP TABLE", 1)
                    )

        @contextmanager
        def session():
            with db.transaction():
                yield db

        self.enterContext(patch.dict(os.environ, TRADE_DATABASE_URL="isolated-journey"))
        self.enterContext(patch.object(radar, "connect", session))
        self.enterContext(patch.object(radar, "buckets", {}))
        self.api = self.enterContext(TestClient(radar.app))
        self.source = self.gallery(
            AUTHOR, "publish", **CARD, photos={"front": photo()}, consent=True
        )["id"]

    def post(self, path, action, *, status=200, grant=None, **data):
        headers = {"Authorization": "Bearer " + grant} if grant else {}
        response = self.api.post(
            "/api/trade/" + path, json={"action": action, **data}, headers=headers
        )
        self.assertEqual(
            response.status_code, status, (path, action, response.json().get("error"))
        )
        return response.json()

    def gallery(self, user, action, **data):
        return self.post("gallery", action, key=user, **data)

    def invite(self, direct):
        proposal = {**CARD, "role": "broker", "byline": "渠道方", "title": "核单试点"}
        self.team = self.gallery(
            CHANNEL,
            "publish",
            **proposal,
            sourceId=self.source,
            inviteOwner=True,
            privateInvite=direct,
            consent=True,
            project={
                "kind": "team",
                "basis": "净回款",
                "milestone": "一周测试",
                "seats": [{"job": "渠道", "share": 50}, {"job": "交付", "share": 50}],
            },
        )["id"]

    def act(self, user, command, version=1, **data):
        return self.gallery(
            user, "project", command=command, version=version, id=self.team, **data
        )

    def test_public_application_consumes_invite_and_reopens_on_withdrawal(self):
        self.invite(False)
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"][0]["id"], self.team)
        self.act(AUTHOR, "apply", **APPLICATION)
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"], [])
        self.assertEqual(self.act(OTHER, "read")["applications"], [])
        self.act(AUTHOR, "withdraw")
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"][0]["id"], self.team)
        self.assertEqual(self.gallery(CHANNEL, "inbox")["pending"], [])

    def test_only_actionable_applications_count_when_one_seat_has_two_candidates(self):
        self.invite(False)
        a = self.act(AUTHOR, "apply", **APPLICATION)["applications"][0]
        self.act(OTHER, "apply", **APPLICATION)
        self.assertEqual(self.gallery(CHANNEL, "inbox")["pending"][0]["count"], 2)
        self.act(CHANNEL, "admit", application=a["id"])
        self.assertEqual(self.gallery(CHANNEL, "inbox")["pending"], [])
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"], [])
        self.act(AUTHOR, "withdraw", 2)
        self.assertEqual(self.gallery(CHANNEL, "inbox")["pending"][0]["count"], 1)
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"][0]["id"], self.team)

    def test_private_invitation_and_versioned_trial_ledger(self):
        self.invite(True)
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"][0]["id"], self.team)
        self.assertEqual(self.gallery(OTHER, "list", ids=[self.team])["items"], [])
        self.assertEqual(self.api.get("/api/trade/feed?kind=team").json()["items"], [])
        self.act(OTHER, "read", status=400)
        self.act(AUTHOR, "acceptInvite")
        self.assertFalse(self.gallery(AUTHOR, "inbox")["invites"])
        self.act(CHANNEL, "agree", 2)
        self.act(AUTHOR, "say", 2, text="能改成55/45吗？")
        revision = self.act(
            CHANNEL,
            "revise",
            2,
            basis="扣减退货与成本",
            milestone="复核十张单据",
            shares=[55, 45],
        )
        self.assertEqual(revision["agreed"], [])
        self.assertEqual(revision["log"][0]["text"], "能改成55/45吗？")
        self.act(AUTHOR, "agree", 2, status=400)
        self.act(AUTHOR, "agree", 3)
        self.assertTrue(self.act(CHANNEL, "agree", 3)["project"]["locked"])
        deal = {
            "label": "TEST",
            "currency": "EUR",
            "paid": 10001,
            "cost": 1000,
            "proof": "TEST-A",
        }
        first = self.act(CHANNEL, "deal", 3, revision=0, refund=0, **deal)["deal"]
        self.assertEqual(first["amounts"], [4951, 4050])
        self.act(AUTHOR, "ack", 3, revision=1)
        self.act(CHANNEL, "deal", 3, revision=1, refund=10000, status=400, **deal)
        correction = self.act(CHANNEL, "deal", 3, revision=1, refund=2001, **deal)
        self.assertEqual(correction["deal"]["amounts"], [3850, 3150])
        self.assertEqual(correction["ledger"][0]["acks"], [1])
        self.assertEqual(correction["deal"]["acks"], [])
        self.act(AUTHOR, "ack", 3, revision=1, status=400)
        self.act(CHANNEL, "ack", 3, revision=2)
        self.assertEqual(self.act(AUTHOR, "ack", 3, revision=2)["deal"]["acks"], [0, 1])
        self.gallery(CHANNEL, "remove", id=self.team)
        self.assertTrue(
            self.gallery(AUTHOR, "list", participating=True)["items"][0]["archived"]
        )
        self.assertEqual(self.act(AUTHOR, "read")["deal"]["revision"], 2)
        self.assertEqual(self.gallery(OTHER, "list", participating=True)["items"], [])

    def test_decline_direct_invitation(self):
        self.invite(True)
        self.act(AUTHOR, "passInvite")
        self.assertEqual(self.gallery(AUTHOR, "inbox")["invites"], [])
        self.assertTrue(self.act(CHANNEL, "read")["project"]["declined"])
        self.act(AUTHOR, "acceptInvite", 2, status=400)

    def test_inquiry_to_three_party_room(self):
        inquiry = {
            "id": self.source,
            "role": "broker",
            "name": "渠道",
            "text": "能试用吗？",
        }
        self.gallery(CHANNEL, "ask", **inquiry)
        self.assertIn(
            "等待", self.gallery(CHANNEL, "ask", status=400, **inquiry)["error"]
        )
        item = self.gallery(AUTHOR, "inbox")["items"][0]
        self.assertIsNone(item["room"])
        self.gallery(AUTHOR, "accept", id=item["id"])
        self.assertIn(
            "已开启", self.gallery(CHANNEL, "ask", status=400, **inquiry)["error"]
        )
        seller = self.gallery(AUTHOR, "inbox")["items"][0]
        broker = self.gallery(CHANNEL, "inbox")["items"][0]
        self.assertEqual(seller["room"], broker["room"])
        self.assertNotEqual(seller["token"], broker["token"])
        self.assertEqual(self.gallery(OTHER, "inbox")["items"], [])

        def room(user, action, **payload):
            return self.post(
                "rooms", action, id=seller["room"], token=user["token"], **payload
            )

        pin = room(seller, "invite", role="buyer")["invite"]
        room(seller, "revoke", role="buyer")
        self.post("rooms", "preview", id=seller["room"], invite=pin, status=400)
        pin = room(seller, "invite", role="buyer")["invite"]
        buyer = self.post("rooms", "join", id=seller["room"], invite=pin, name="买家")
        self.assertEqual(buyer["messages"][0]["text"], "能试用吗？")
        for _ in range(2):
            messages = room(buyer, "say", text="周三演示", clientId="test-msg")[
                "messages"
            ]
            self.assertEqual(len(messages), 2)
        room(broker, "terms", revision=0, terms="周三试用")
        room(seller, "agree", revision=1)
        room(seller, "intent", revision=1)
        changed = room(buyer, "terms", revision=1, terms="周四试用")
        self.assertEqual(changed["intent"], {})
        self.assertEqual(changed["agreed"], [])
        room(buyer, "agree", revision=1, status=400)
        for member in [buyer, seller, broker]:
            room(member, "agree", revision=2)
        room(broker, "intent", revision=2, status=400)
        room(buyer, "intent", revision=2)
        self.assertEqual(
            set(room(seller, "intent", revision=2)["intent"]), {"buyer", "seller"}
        )
        self.assertEqual(set(room(seller, "withdraw", revision=2)["intent"]), {"buyer"})
        self.gallery(AUTHOR, "remove", id=self.source)
        self.assertEqual(
            self.gallery(CHANNEL, "inbox")["items"][0]["room"], seller["room"]
        )

    def test_closed_inquiry_does_not_point_to_nonexistent_room(self):
        question = {
            "id": self.source,
            "role": "buyer",
            "name": "买家",
            "text": "能试用吗？",
        }
        self.gallery(OTHER, "ask", **question)
        item = self.gallery(AUTHOR, "inbox")["items"][0]
        self.gallery(AUTHOR, "dismiss", id=item["id"])
        self.assertEqual(self.gallery(OTHER, "inbox")["items"], [])
        self.assertIn(
            "已结束", self.gallery(OTHER, "ask", status=400, **question)["error"]
        )

    def test_public_opening_to_authorized_agent_application(self):
        self.invite(False)
        link = f"/api/trade/feed?id={self.team}&worker=agent"
        original = self.api.get(link).json()["items"][0]["openings"][0]
        self.act(
            CHANNEL,
            "revise",
            shares=[60, 40],
            basis="到账扣除退款",
            milestone="周二演示",
        )
        token = self.gallery(OTHER, "grant", scope="inquiry", consent=True)["token"]

        def apply(opening, status):
            return self.post(
                "automation",
                "apply",
                grant=token,
                id=self.team,
                version=opening["version"],
                status=status,
                **{**APPLICATION, "slot": opening["slot"]},
            )

        self.assertIn("刷新", apply(original, 400)["error"])
        latest = self.api.get(link).json()["items"][0]["openings"][0]
        self.assertEqual((latest["version"], latest["share"]), (2, 40))
        apply(latest, 200)
        public = self.api.get(link).json()["items"][0]
        self.assertNotIn("_crew", public)
        self.assertNotIn(APPLICATION["proposal"], str(public))
        application = self.act(CHANNEL, "read")["applications"][0]
        self.assertEqual(application["worker"], "agent")
        self.act(CHANNEL, "admit", version=2, application=application["id"])
        self.assertEqual(self.api.get(link).json()["emptyReason"], "no_match")
        record = self.api.get(f"/api/trade/feed?id={self.team}").json()["items"][0]
        self.assertEqual(record["openings"], [])
        self.assertFalse(record["project"]["locked"])

    def test_separate_agent_permissions_and_revocation(self):
        self.invite(False)
        token = self.gallery(
            OTHER, "grant", scope="inquiry", duration="30", consent=True
        )["token"]
        self.post("automation", "publish", grant=token, status=400, **CARD)
        self.post(
            "automation", "apply", grant=token, id=self.team, version=1, **APPLICATION
        )
        self.assertEqual(
            self.act(CHANNEL, "read")["applications"][0]["worker"], "agent"
        )
        self.gallery(OTHER, "revoke", scope="inquiry")
        self.post(
            "automation",
            "ask",
            grant=token,
            id=self.source,
            role="buyer",
            name="买家",
            text="试用",
            status=400,
        )
        pub = self.gallery(OTHER, "grant", scope="publish", consent=True)["token"]
        item = {
            **CARD,
            "title": "第二款产品",
            "photos": {"front": photo()},
            "requestId": "retry",
        }
        first = self.post("automation", "publish", grant=pub, **item)
        repeated = self.post("automation", "publish", grant=pub, **item)
        self.assertTrue(repeated["reused"])
        self.assertEqual(first["id"], repeated["id"])
        self.gallery(OTHER, "revoke", scope="publish")
        self.post("automation", "publish", grant=pub, status=400, **item)
        self.assertEqual(len(self.gallery(OTHER, "list", mine=True)["items"]), 1)

    def test_card_preview_public_media_and_discussion_lifecycle(self):
        draft = {**CARD, "title": "另一份草稿", "photos": {"front": photo()}}
        self.assertFalse(self.post("automation", "preview", **draft)["published"])
        feed = self.api.get("/api/trade/feed").json()
        self.assertEqual([post["id"] for post in feed["items"]], [self.source])
        url = feed["items"][0]["photos"]["front"]
        self.assertEqual(self.api.get(url).headers["content-type"], "image/webp")

        def social(user, op, **data):
            return self.gallery(user, "social", op=op, id=self.source, **data)

        for _ in range(2):
            self.assertEqual(social(OTHER, "like")["count"], 1)
        self.assertEqual(social(OTHER, "unlike")["count"], 0)
        comment = social(OTHER, "comment", name="试用者", text="支持整箱吗？")[
            "comments"
        ][0]
        reply = social(
            AUTHOR, "comment", name="原作者", text="支持", replyTo=comment["id"]
        )
        self.assertTrue(reply["comments"][1]["author"])
        self.assertEqual(reply["comments"][1]["replyTo"], comment["id"])
        self.assertFalse(social(CHANNEL, "read")["comments"][0]["removable"])
        social(OTHER, "delete", note=comment["id"])
        self.assertEqual(len(social(AUTHOR, "read")["comments"]), 1)
        self.gallery(AUTHOR, "remove", id=self.source)
        self.assertEqual(self.api.get(url).status_code, 404)
        self.assertEqual(
            self.api.get("/api/trade/feed").json()["emptyReason"], "no_public_posts"
        )
