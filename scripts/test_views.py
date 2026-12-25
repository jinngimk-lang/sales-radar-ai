"""Offline publishing and image provider contract."""

import base64
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch

from PIL import Image

from radar_api import gallery, studio
from radar_api.rooms import Invalid


def photo():
    buf = BytesIO()
    Image.new("RGB", (300, 150), "orange").save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


class StudioTest(TestCase):
    def test_free_layout_roundtrip(self):
        b = {
            "product": "豆",
            "byline": "TAKO",
            "title": "样图",
            "role": "seller",
            "description": "试用",
            "freePhotos": True,
            "photos": {"front": photo()},
        }
        meta = gallery.prepare(b, preview=True)["preview"]
        self.assertTrue(meta["freePhotos"])
        self.assertEqual(meta["slots"], ["front"])
        with self.assertRaises(Invalid):
            gallery.prepare(
                {**b, "photos": {**b["photos"], "aiFront": photo()}}, preview=True
            )
        b["photos"].update(dict.fromkeys(("aiFront", "aiSide", "aiBack"), photo()))
        meta = gallery.prepare(b, preview=True)["preview"]
        self.assertTrue(meta["hasViews"])
        self.assertEqual(meta["slots"], ["front"])
        self.assertNotIn("photos", meta)

    def test_opaque_reference(self):
        self.assertTrue(studio.reference(photo()).startswith("data:image/jpeg;base64,"))

    def test_gateway(self):
        with (
            patch.object(studio.httpx, "post") as gen,
            patch.object(studio.httpx, "get") as get,
        ):
            gen.return_value.raise_for_status.return_value.json.return_value = {
                "data": {"assets": [{"url": "/api/v1/media/assets/abc-123"}]}
            }
            get.return_value.raise_for_status.return_value.content = base64.b64decode(
                photo().split(",")[1]
            )
            self.assertTrue(
                studio.render(photo(), {}, "dummy")["sheet"].startswith(
                    "data:image/webp;"
                )
            )
            self.assertEqual(gen.call_args.kwargs["json"]["count"], 1)
            gen.assert_called_once()
            get.assert_called_once()
            gen.return_value.raise_for_status.return_value.json.return_value = {
                "data": {"assets": [{"url": "https://other.example/img"}]}
            }
            with self.assertRaises(Invalid):
                studio.render(photo(), {}, "dummy")
            get.assert_called_once()

    def test_unavailable(self):
        with patch.object(studio.httpx, "get") as get:
            get.return_value.raise_for_status.return_value.json.return_value = {
                "data": [
                    {
                        "id": "ai_image",
                        "enabled": True,
                        "available": True,
                        "quota": {"remaining": 0},
                    }
                ]
            }
            with self.assertRaises(Invalid):
                studio.options("dummy")
