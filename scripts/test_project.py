from unittest import TestCase

from radar_api import gallery, project
from radar_api.rooms import Invalid


class ProjectTest(TestCase):
    def setUp(self):
        self.body = {
            "byline": "A",
            "project": project.plan(
                {
                    "kind": "wish",
                    "basis": "收到约定的交付款",
                    "milestone": "验收原型",
                    "seats": [
                        {"job": "队长", "share": 60},
                        {"job": "技术", "share": 40},
                    ],
                }
            ),
        }

    def run_as(self, who, command, **kw):
        return project.update(
            self.body,
            who == "a",
            who,
            {"command": command, "version": self.body["project"]["version"], **kw},
        )

    def test_versioned_team(self):
        resume = {"name": "B", "resume": "private", "slot": 1, "proposal": "45%"}
        self.run_as("b", "apply", **resume)
        self.assertNotIn("private", str(self.run_as("c", "read")))
        key = self.run_as("a", "read")["applications"][0]["id"]
        with self.assertRaises(Invalid):
            self.run_as("c", "admit", application=key)
        self.run_as("a", "admit", application=key)
        self.run_as("a", "agree")
        self.run_as("a", "revise", shares=[55, 45], basis="回款", milestone="演示")
        self.assertEqual(self.run_as("a", "read")["agreed"], [])
        with self.assertRaises(Invalid):
            self.run_as("b", "agree", version=1)
        self.run_as("b", "agree")
        self.assertTrue(self.run_as("a", "agree")["project"]["locked"])
        with self.assertRaises(Invalid):
            self.run_as("a", "revise", shares=[100, 0], basis="修改", milestone="演示")

    def test_worker_consent_and_visibility(self):
        facts = {"slot": 1, "name": "A", "resume": "demo", "proposal": "按交付"}
        with self.assertRaises(Invalid):
            self.run_as("agent", "apply", worker="bad", **facts)
        self.run_as("agent", "apply", worker="agent", **facts)
        self.assertEqual(self.run_as("a", "read")["applications"][0]["worker"], "agent")
        self.assertEqual(self.run_as("c", "read")["applications"], [])
        with self.assertRaises(Invalid):
            self.run_as("agent", "agree")

    def test_totals_and_optional_media(self):
        p = self.body["project"]
        post = {
            "product": "原型",
            "title": "愿望",
            "description": "测试",
            "role": "buyer",
            **self.body,
        }
        self.assertEqual(gallery.prepare(post, True)["preview"]["slots"], [])
        p["seats"][0]["share"] = 61
        with self.assertRaises(Invalid):
            project.plan(p)
