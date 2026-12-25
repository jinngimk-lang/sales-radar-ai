"""Card stories are separate from claims, contact fields and sending permission."""

import json
from unittest import TestCase
from unittest.mock import Mock, patch

from radar_api import agent, gallery, inspiration
from radar_api.rooms import Invalid
from scripts.test_views import photo


class Notes(TestCase):
    def setUp(self):
        self.card = {
            "product": "工业机器人",
            "role": "seller",
            "title": "最后一颗星",
            "description": "样品 2 台",
            "byline": "作者",
            "photos": {"front": photo()},
        }

    def test_preview(self):
        self.assertNotIn("note", gallery.prepare(self.card, True)["preview"])
        fields = {
            "note": "第一段。\n\n第二段。",
            "email": "contact@example.org",
            "profiles": ["https://www.instagram.com/studio/", "https://x.com/studio"],
        }
        result = gallery.prepare({**self.card, **fields}, True)["preview"]
        self.assertEqual({k: result[k] for k in fields}, fields)
        for bad in [
            {"note": "x" * 1201},
            {"email": "a@b.com\ncc:a@b.com"},
            {"profiles": ["javascript:foo"]},
            {"profiles": ["https://instagram.com.fake.com/user"]},
            {"profiles": ["https://x.com@evil.com/link"]},
            {"profiles": ["https://x.com/intent/post"]},
        ]:
            with self.assertRaises(Invalid):
                gallery.prepare({**self.card, **bad}, True)

    def test_style_prompt(self):
        b = {
            "term": "工业机器人",
            "role": "seller",
            "stage": 11,
            "question": "写成片尾",
            "draft": self.card | {"note": "一颗星", "email": "hidden@example.com"},
            "tone": "cinema",
        }
        prompts = set()
        for channel in (
            "tako",
            "xiaohongshu",
            "douyin",
            "instagram",
            "tiktok",
            "facebook",
            "x",
        ):
            messages = agent.creative_prompt({**b, "channel": channel})
            prompts.add(messages[0]["content"])
            data = json.loads(messages[1]["content"])
            self.assertEqual(data["draft"]["note"], "一颗星")
            self.assertNotIn("hidden@", messages[1]["content"])
            self.assertNotIn("data:image", messages[1]["content"])
        self.assertEqual(len(prompts), 7)
        with self.assertRaises(Invalid):
            agent.creative_prompt({**b, "channel": "unexpected"})
        ans = {
            "title": "星",
            "why": "装配",
            "note": "小故事",
            "stage": 11,
            "description": "样品 2 台",
        }
        with patch.object(
            agent, "generate", return_value={"data": {"message": json.dumps(ans)}}
        ):
            self.assertEqual(agent.creative_answer(messages)["note"], "小故事")

    def test_filter_robot_news(self):
        noise = [
            {"title": "Chip controls may restrict AI exports"},
            {"title": "Driver of a viral meme car"},
        ]
        self.assertFalse(inspiration.matches("工业机器人", noise))
        self.assertEqual(
            inspiration.matches(
                "机械臂", noise + [{"title": "Factory assembly robots sort parcels"}]
            )[0]["stage"],
            11,
        )
        self.assertTrue(
            inspiration.matches(
                "工业机器人", [{"title": "F1 pit stop tools set a new record"}]
            )
        )
        self.assertFalse(
            inspiration.matches(
                "工业机器人", [{"title": "F1 pit stop tools set a new record"}]
            )[0]["automatic"]
        )
        self.assertTrue(
            inspiration.matches(
                "工业机器人", [{"title": "Robotic gripper can pick up small parts"}]
            )[0]["automatic"]
        )

    def test_cooperation_copy(self):
        card = {
            "term": "工业机器人",
            "stage": 11,
            "role": "seller",
            "question": "创作随笔",
        }
        ans = {
            "title": "星",
            "stage": 11,
            "why": "装配",
            "note": "一颗星。",
            "description": "草稿为空，待补充可展示的机器人末端。确认前不补写参数。",
        }
        with patch.object(
            agent, "generate", return_value={"data": {"message": json.dumps(ans)}}
        ):
            result = agent.creative_answer(agent.creative_prompt(card))
            self.assertIn("工业机器人", result["description"])
            self.assertNotIn("草稿", result["description"])
            card["draft"] = {"description": "首批 30 套，12.50 mm"}
            self.assertEqual(
                agent.creative_answer(agent.creative_prompt(card))["description"],
                card["draft"]["description"],
            )
            ans["description"] = "首批 30 套，12.5 mm"
            with patch.object(
                agent, "generate", return_value={"data": {"message": json.dumps(ans)}}
            ):
                self.assertEqual(
                    agent.creative_answer(agent.creative_prompt(card))["description"],
                    card["draft"]["description"],
                )

    def test_no_cross_grant(self):
        db = Mock()
        for action, prefix in [("ask", "pub"), ("apply", "pub"), ("publish", "msg")]:
            with self.assertRaises(Invalid):
                gallery.automation(
                    db,
                    {"action": action},
                    "local",
                    "Bearer tako_" + prefix + "_" + "a" * 64,
                )
        db.execute.assert_not_called()
