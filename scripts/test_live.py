import json
import unittest
from unittest.mock import patch

from radar_api import agent, gallery
from radar_api import inspiration as news
from radar_api.rooms import Invalid
from scripts.test_views import photo


class Fresh(unittest.TestCase):
    def test_requested_product_takes_priority_over_customer_context(self):
        for query in ("有仓储客户，找机械臂", "warehouse, looking for robot arm"):
            words = gallery.intent_terms(query)
            self.assertIn("%机械臂%", words)
            self.assertNotIn("%仓库%", words)
        self.assertIn("%仓库%", gallery.intent_terms("仓储"))

    def row(self, category, title):
        return {
            "title": title,
            "category": category,
            "date": "2026-12-26T18:02:00+00:00",
            "source": "Test",
            "id": category,
            "url": "https://news.google.com/rss/" + category,
        }

    def test_no_cache(self):
        with patch.object(
            news,
            "pull_live",
            side_effect=lambda category, *a: [
                self.row(category, category + " 实况更新")
            ],
        ) as get:
            a = news.scan("机械臂", "CN")
            b = news.scan("机械臂", "CN")
            self.assertNotEqual(a["scanId"], b["scanId"])
            self.assertGreaterEqual(get.call_count, 12)
            for group in ["热梗", "动漫", "院线", "新闻"]:
                self.assertIn(group, [r["category"] for r in b["items"]])

    def test_scene_label_and_sources(self):
        a = {
            "title": "示例",
            "product": "机械臂",
            "byline": "样机",
            "role": "seller",
            "description": "试点",
            "photos": {"front": photo(), "aiScene": photo()},
        }
        preview = gallery.prepare(a, True)["preview"]
        self.assertEqual(preview["slots"], ["front"])
        self.assertTrue(preview["hasScene"])
        with self.assertRaises(Invalid):
            gallery.prepare({**a, "photos": {"aiScene": photo()}}, True)

    def test_free_scene(self):
        data = {
            "role": "seller",
            "draft": {"description": "样机"},
            "product": "机械臂",
            "live": True,
            "recent_news": [self.row("热梗", "test")],
        }
        answer = {
            "title": "标题",
            "why": "工位",
            "note": "一台样机",
            "description": "样机",
            "scene": "仓库升起的清晨",
            "sourceId": "热梗",
        }
        with patch.object(
            agent, "generate", return_value={"data": {"message": json.dumps(answer)}}
        ):
            r = agent.creative_answer([{}, {"content": json.dumps(data)}])
            self.assertEqual(r["stage"], -1)
            self.assertEqual(r["reference"]["source"], "Test")
            self.assertEqual(r["scene"], answer["scene"])
            data["recent_news"] = []
            with self.assertRaises(Invalid):
                agent.creative_answer([{}, {"content": json.dumps(data)}])

    def test_refresh_both_paths_before_reserving(self):
        from api import radar

        req = {
            "term": "机械臂",
            "role": "seller",
            "question": "上料",
            "stage": -1,
            "live": False,
        }
        with (
            patch.object(news, "scan", return_value={"items": []}) as text_scan,
            patch.object(radar, "scan", return_value={"items": []}) as image_scan,
            patch.object(radar, "reserve") as quota,
            patch.object(radar.studio, "reference", return_value="demo"),
        ):
            for _ in range(2):
                with self.assertRaises(Invalid):
                    radar.dispatch("creative", req, "local")
                with self.assertRaises(Invalid):
                    radar.dispatch("scene", dict(req, consent=True), "local")
            self.assertEqual(text_scan.call_count, 2)
            self.assertEqual(image_scan.call_count, 2)
            quota.assert_not_called()

    def test_prompt_excludes_templates(self):
        req = {
            "term": "机械臂",
            "role": "seller",
            "question": "上料",
            "stage": 2,
            "live": True,
        }
        with patch.object(
            news,
            "scan",
            return_value={
                "items": [self.row("院线", "示例")],
                "checkedAt": "today",
                "market": "CN",
            },
        ):
            messages = agent.creative_prompt(req)
            self.assertNotIn("固定模板", messages[0]["content"])
            data = json.loads(messages[1]["content"])
            self.assertNotIn("scenes", data)
            self.assertEqual(data["recent_news"][0]["category"], "院线")
            with self.assertRaises(Invalid):
                agent.creative_prompt(dict(req, inspiration="missing"))

    def test_scene_render_passes_product_and_verified_story_only(self):
        from api import radar

        req = {
            "term": "机械臂",
            "scene": "工厂",
            "inspiration": "新闻",
            "photo": "demo",
            "consent": True,
        }
        with (
            patch.object(
                radar,
                "scan",
                return_value={
                    "items": [self.row("新闻", "已选"), self.row("院线", "其他")]
                },
            ),
            patch.object(radar.studio, "reference", return_value="subject"),
            patch.object(radar.studio, "options", return_value={}),
            patch.object(radar, "connect"),
            patch.object(radar, "client_id", return_value="test"),
            patch.object(radar, "reserve", return_value=True),
            patch.object(
                radar.studio, "render", return_value={"sheet": "test"}
            ) as render,
        ):
            radar.dispatch("scene", req, "local")
            self.assertEqual(render.call_count, 1)
            self.assertEqual(render.call_args.args[0], "subject")
            brief = json.loads(render.call_args.args[-1])
            self.assertEqual(
                brief["cultural_context"], [{"topic": "新闻", "headline": "已选"}]
            )

    def test_social_ownership(self):
        body = {}

        def action(who, op, **kw):
            return gallery.social(body, who, "owner", dict(op=op, **kw))

        action("a", "like")
        self.assertEqual(action("a", "like")["count"], 1)
        self.assertEqual(action("a", "unlike")["count"], 0)
        note = action("a", "comment", name="试点", text="能演示吗")["comments"][0]
        reply = action(
            "owner", "comment", name="作者", text="可以", replyTo=note["id"]
        )["comments"][-1]
        self.assertTrue(reply["author"])
        self.assertNotIn("owner", note)
        with self.assertRaises(Invalid):
            action("b", "delete", note=note["id"])
        action("a", "delete", note=note["id"])
        with self.assertRaises(Invalid):
            action("b", "comment", name="试点", text="同问", replyTo=note["id"])

    def test_media_and_relevance(self):
        with self.assertRaises(Invalid):
            gallery.clip_bytes("data:video/mp4;base64,AAAA")
        self.assertFalse(news.relevant("新闻", "地震事故"))
        self.assertFalse(news.relevant("动漫", "软件批发"))
        self.assertFalse(news.relevant("院线", "好像你拍的电影票房不是很好"))
        self.assertFalse(news.relevant("院线", "#演员超话# 演唱会电影正在热映"))
        self.assertTrue(news.relevant("院线", "《新作》今日上映"))
        self.assertIn(
            "%字幕校对%", gallery.intent_terms("我有配音客户，找字幕 校对工具")
        )


class Ledger(unittest.TestCase):
    def setUp(self):
        from radar_api import project

        self.update = project.update
        self.body = {
            "privateInvite": True,
            "_recipient": "maker",
            "project": project.plan(
                {
                    "kind": "team",
                    "seats": [
                        {"job": "渠道", "share": 35},
                        {"job": "交付", "share": 65, "mode": "hybrid", "task": "验收"},
                    ],
                    "basis": "净回款",
                    "milestone": "验收",
                }
            ),
        }
        self.values = {
            "revision": 0,
            "paid": 1000000,
            "refund": 100000,
            "cost": 300000,
            "label": "A",
            "proof": "receipt",
            "currency": "CNY",
        }

    def send(self, who, cmd, **kw):
        return self.update(
            self.body,
            who == "sales",
            who,
            dict(command=cmd, version=self.body["project"]["version"], **kw),
        )

    def lock(self):
        self.send("maker", "acceptInvite")
        self.send("sales", "agree")
        self.send("maker", "agree")

    def test_private(self):
        with self.assertRaises(Invalid):
            self.send("other", "acceptInvite")
        with self.assertRaises(Invalid):
            self.send("other", "apply", slot=1)
        with self.assertRaises(Invalid):
            self.send("sales", "deal", **self.values)
        self.send("maker", "passInvite")
        with self.assertRaises(Invalid):
            self.send("maker", "acceptInvite")

    def test_ledger(self):
        self.lock()
        with self.assertRaises(Invalid):
            self.send("maker", "deal", **self.values)
        with self.assertRaises(Invalid):
            self.send("sales", "deal", **dict(self.values, cost=1000000))
        rec = self.send("sales", "deal", **self.values)
        self.assertEqual(rec["deal"]["amounts"], [210000, 390000])
        self.assertIsNone(self.send("other", "read")["deal"])
        self.send("sales", "ack", revision=1)
        self.send("maker", "ack", revision=1)
        new = self.send("sales", "deal", **dict(self.values, revision=1, paid=1000003))
        self.assertEqual(new["deal"]["amounts"], [210001, 390002])
        self.assertEqual(new["ledger"][0]["acks"], [0, 1])
        self.assertEqual(new["deal"]["acks"], [])
        with self.assertRaises(Invalid):
            self.send("maker", "ack", revision=1)
        with self.assertRaises(Invalid):
            self.send("sales", "deal", **self.values)

    def test_withdraw_ends_direct(self):
        self.send("maker", "acceptInvite")
        self.send("maker", "withdraw")
        with self.assertRaises(Invalid):
            self.send("maker", "acceptInvite")

    def test_deal_identity(self):
        self.lock()
        self.send("sales", "deal", **self.values)
        for diff in [{"currency": "USD"}, {"label": "B"}]:
            with self.assertRaises(Invalid):
                self.send("sales", "deal", **dict(self.values, revision=1, **diff))
