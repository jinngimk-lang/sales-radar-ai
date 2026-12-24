"""Offline checks for the TAKO Python services. Run python -m unittest scripts.test_tako."""

import json
import unittest
from unittest.mock import patch

from radar_api import agent, inspiration
from radar_api.rooms import Invalid


class SceneBriefTests(unittest.TestCase):
    def test_photo_and_evidence_boundaries(self):
        topic = {
            "id": "a",
            "title": "Coffee tasting",
            "date": "2026-12-22",
            "source": "Test",
            "stage": 5,
            "why": "Pair",
        }
        with patch.object(inspiration, "scan", return_value={"items": [topic]}):
            body = {
                "term": "咖啡",
                "role": "seller",
                "question": "等待",
                "inspiration": "a",
                "stage": 5,
                "photo": "竖图 · 暖调",
                "raw_image": "private_image",
                "key": "publisher_token",
            }
            messages = agent.creative_prompt(body)
            text = messages[-1]["content"]
            data = json.loads(text)
            self.assertEqual(data["recent_news"][0]["title"], topic["title"])
            self.assertEqual(data["photo"], body["photo"])
            self.assertNotIn("private_image", text)
            self.assertNotIn("publisher_token", text)
            with self.assertRaises(Invalid):
                agent.creative_prompt(dict(body, inspiration="stale"))

    def test_template_range(self):
        for index in [5, -1, len(agent.SCENES), True]:
            data = {"stage": index, "title": "等第二杯", "why": "候车"}
            with patch.object(
                agent, "generate", return_value={"data": {"message": json.dumps(data)}}
            ) as call:
                if index == 5:
                    self.assertEqual(agent.creative_answer([]), data)
                else:
                    with self.assertRaises(Invalid):
                        agent.creative_answer([])
                call.assert_called_once()

    def test_truncated_response_is_not_retried(self):
        with (
            patch.dict(agent.os.environ, {"SKILLROUTER_API_KEY": "placeholder"}),
            patch.object(agent.httpx, "post") as post,
        ):
            post.return_value.raise_for_status.return_value.json.return_value = {
                "choices": [
                    {"message": {"content": "partial"}, "finish_reason": "length"}
                ]
            }
            with self.assertRaises(ValueError):
                agent.generate([], True)
            post.assert_called_once()

    def test_trade_agent_excludes_chat_and_unlisted_fields(self):
        messages = agent.prompt(
            {
                "term": "PV",
                "role": "seller",
                "message": "sources?",
                "evidence": [{"name": "Solar", "summary": "Panels", "token": "private"}]
                * 10,
                "inbox": "unrelated",
            },
            True,
        )
        body = json.loads(messages[-1]["content"])
        self.assertEqual(len(body["evidence"]), 5)
        self.assertNotIn("token", body["evidence"][0])
        self.assertNotIn("inbox", body)


class FeedTests(unittest.TestCase):
    def test_time_host_and_event_filters(self):
        now = 1735732800
        recent = "Wed, 01 Jan 2025 11:00:00 GMT"
        stories = [
            ("Coffee", recent, "bbc.com"),
            ("Coffee", recent, "bbc.com.example.org"),
            ("Coffee", "Wed, 01 Jan 2025 13:00:00 GMT", "bbc.com"),
            ("Coffee", "Wed, 25 Dec 2024 11:00:00 GMT", "bbc.com"),
            ("Accident", recent, "bbc.com"),
        ]
        rss = "".join(
            f"<item><title>{title}</title><pubDate>{date}</pubDate><link>https://{host}/story</link></item>"
            for title, date, host in stories
        )
        items = inspiration.parse(
            f"<rss><channel>{rss}</channel></rss>".encode(), "Test", now
        )
        self.assertEqual(len(items), 1)
        self.assertEqual(inspiration.matches("咖啡豆", items)[0]["stage"], 5)
        self.assertEqual(inspiration.matches("team", items), [])

    def test_event_ranking(self):
        news = [
            {"title": "Coffee supply update", "date": "2026-01-05", "source": "A"},
            {
                "title": "New coffee tasting exhibit",
                "date": "2026-01-02",
                "source": "B",
            },
            {
                "title": "Coffee tasting exhibit opens",
                "date": "2026-01-03",
                "source": "C",
            },
        ]
        self.assertEqual(
            inspiration.matches("咖啡", news)[0]["title"], news[2]["title"]
        )
        self.assertEqual(inspiration.matches("exhibit", news)[0]["stage"], 4)

    def test_word_boundaries(self):
        self.assertEqual(
            inspiration.matches(
                "工业机器人", [{"title": "Airlines are sending postcards"}]
            ),
            [],
        )
        self.assertEqual(
            inspiration.matches("机器人", [{"title": "Robots race in F1"}])[0]["stage"],
            9,
        )
