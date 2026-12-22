"""D-196 — Telegram caption layout and inline keyboard in the publish bridge.

Contract under test: `local/canonical/social_publish_local.py`.

  - the clean caption layout: title, price in Tomans, highlights, hashtags;
  - a URL-only buy button built from the product's own purchase URL;
  - the button becomes a `reply_markup.inline_keyboard` row on the live
    photo/text transport ref (never dropped);
  - a keyboard for a foreign domain is refused locally (Class-B).
"""

import importlib.util
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parent
for entry in (str(LOCAL), str(LOCAL / "services")):
    if entry not in sys.path:
        sys.path.insert(0, entry)

from canonical import social_publish_local as spl  # noqa: E402
from canonical.fashion_social_bundler import validate_bundle_payload  # noqa: E402

PRODUCT_ID = "02c012ec-117c-4ac0-9b5c-0cb9fd89344a"
MEDIA_HASH = "7413eef2d153c6cb6cd10a1def7adadb49a91c1abc70e3aa79c672f7bc16bdce"
SLOT = "2030-01-01T09:00:00Z"
URL = "https://shop.example.com/products/silk-shirt"
TEXT = "«شومیز ابریشمی یقه گرد»\n\n#ابریشم #چهارفصل"


def _request(*, text=TEXT, purchase_url=URL, telegram=None, product=None):
    base_product = {
        "id": PRODUCT_ID,
        "title": "شومیز ابریشمی یقه گرد",
        "descriptionRaw": "شومیز ابریشمی یقه گرد مناسب چهارفصل",
        "metaDescription": "«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل و "
                           "جزئیات این محصول را در صفحهٔ محصول ببینید.",
    }
    base_product.update(product or {})
    request = {
        "product": base_product,
        "channels": {
            "instagram": {"caption": "کپشن آزمایشی\n\n#ابریشم", "scheduled_slot": SLOT,
                          "aspect_ratio": "4:5"},
            "telegram": {"text": text, "chat_id": "@shop_demo",
                         "scheduled_slot": SLOT, **(telegram or {})},
        },
        "hashtags": ["ابریشم", "چهارفصل", "پوشاک"],
        "media": [{"media_ref": "/media/products/sha256/74/x.jpg",
                   "media_hash": MEDIA_HASH, "file_size_bytes": 155496,
                   "type": "photo"}],
        "seo": {
            "meta_description_fa":
                "«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل و جزئیات "
                "این محصول را در صفحهٔ محصول ببینید.",
            "seo_keywords": ["ابریشم", "چهارفصل", "پوشاک"],
        },
        "source": {"copy_schema": "caption_proposal.v1",
                   "copy_task": "generate_caption",
                   "copy_provider": "mock", "copy_model": "mock-1"},
    }
    if purchase_url:
        request["purchase_url"] = purchase_url
    return request


class CaptionFormatTests(unittest.TestCase):
    def test_toman_format_uses_thousand_separators(self):
        self.assertEqual(spl.format_toman(1_250_000), "1,250,000")
        self.assertEqual(spl.format_toman("2500000"), "2,500,000")
        self.assertEqual(spl.format_toman(0), "")
        self.assertEqual(spl.format_toman(None), "")

    def test_caption_layout_is_title_price_features_and_hashtags(self):
        text = spl.format_telegram_caption(
            "شومیز ابریشمی یقه گرد", 1_250_000,
            ["جنس: ابریشم", "فصل: چهارفصل"], ["ابریشم", "چهارفصل"],
            "برای چهارفصل؛ همین را بردار.")
        self.assertEqual(text, "\n\n".join([
            "✨ شومیز ابریشمی یقه گرد",
            "برای چهارفصل؛ همین را بردار.",
            "💰 قیمت: 1,250,000 تومان",
            "• جنس: ابریشم\n• فصل: چهارفصل",
            "#ابریشم #چهارفصل",
        ]))

    def test_build_payload_composes_absent_text(self):
        request = _request(text="", product={
            "price_toman": 1_250_000, "features": ["جنس: ابریشم"]})
        payload, _ = spl.build_payload(request)
        telegram = payload["telegram"]
        self.assertIn("✨ شومیز ابریشمی یقه گرد", telegram["text"])
        self.assertIn("💰 قیمت: 1,250,000 تومان", telegram["text"])
        self.assertIn("• جنس: ابریشم", telegram["text"])
        self.assertIn("#ابریشم #چهارفصل #پوشاک", telegram["text"])
        self.assertEqual(validate_bundle_payload(payload), [])


class InlineKeyboardTests(unittest.TestCase):
    def test_purchase_url_becomes_a_url_only_button(self):
        payload, _ = spl.build_payload(_request())
        telegram = payload["telegram"]
        self.assertEqual(telegram["inline_keyboard"], [[{
            "text": spl.PURCHASE_BUTTON_LABEL, "url": URL}]])
        self.assertEqual(validate_bundle_payload(payload), [])
        snapshot = spl.snapshot_view(payload)
        self.assertEqual(snapshot["telegram"]["inline_keyboard"],
                         telegram["inline_keyboard"])

    def test_explicit_label_is_kept(self):
        payload, _ = spl.build_payload(_request(
            telegram={"button_text": "همین حالا بخر"}))
        button = payload["telegram"]["inline_keyboard"][0][0]
        self.assertEqual(button["text"], "همین حالا بخر")
        self.assertEqual(button["url"], URL)

    def test_explicit_keyboard_is_validated_and_pinned(self):
        keyboard = [[{"text": "خرید", "url": URL}]]
        payload, _ = spl.build_payload(_request(telegram={
            "inline_keyboard": keyboard}))
        self.assertEqual(payload["telegram"]["inline_keyboard"], keyboard)

        with self.assertRaises(spl.SocialPublishError) as caught:
            spl.build_payload(_request(telegram={"inline_keyboard": [[{
                "text": "خرید", "url": "https://evil.example.net/x"}]]}))
        self.assertEqual(caught.exception.code, "INVALID_CHANNEL_PAYLOAD")

    def test_public_placeholder_domain_is_accepted(self):
        # A development sample domain is a normal public host: no whitelist
        # error, and the button is pinned to it.
        url = "https://shoplifske.ir/p/sample-hoodie"
        payload, _ = spl.build_payload(_request(purchase_url=url))
        self.assertEqual(payload["telegram"]["inline_keyboard"][0][0]["url"],
                         url)

    def test_no_purchase_url_means_no_keyboard(self):
        payload, _ = spl.build_payload(_request(purchase_url=""))
        self.assertNotIn("inline_keyboard", payload["telegram"])

    def test_both_buttons_when_telegram_admin_url_is_configured(self):
        admin_url = "https://t.me/shop_admin"
        request = _request()
        request["telegram_admin_url"] = admin_url
        payload, _ = spl.build_payload(request)
        expected = [[
            {"text": spl.WEBSITE_BUTTON_LABEL, "url": URL},
            {"text": spl.TELEGRAM_ORDER_BUTTON_LABEL, "url": admin_url},
        ]]
        self.assertEqual(payload["telegram"]["inline_keyboard"], expected)
        self.assertEqual(validate_bundle_payload(payload), [])
        self.assertEqual(
            spl.snapshot_view(payload)["telegram"]["inline_keyboard"],
            expected,
        )

    def test_admin_button_alone_when_site_url_is_missing(self):
        # With the admin destination configured but no site URL, only the
        # Telegram order button is built.
        request = _request(purchase_url="")
        request["telegram_admin_url"] = "https://t.me/shop_admin"
        payload, _ = spl.build_payload(request)
        self.assertEqual(payload["telegram"]["inline_keyboard"], [[{
            "text": spl.TELEGRAM_ORDER_BUTTON_LABEL,
            "url": "https://t.me/shop_admin",
        }]])
        self.assertEqual(validate_bundle_payload(payload), [])

    def test_explicit_keyboard_can_carry_both_pinned_urls(self):
        admin_url = "https://t.me/shop_admin"
        keyboard = [[
            {"text": spl.WEBSITE_BUTTON_LABEL, "url": URL},
            {"text": spl.TELEGRAM_ORDER_BUTTON_LABEL, "url": admin_url},
        ]]
        request = _request(telegram={"inline_keyboard": keyboard})
        request["telegram_admin_url"] = admin_url
        payload, _ = spl.build_payload(request)
        self.assertEqual(payload["telegram"]["inline_keyboard"], keyboard)
        self.assertEqual(validate_bundle_payload(payload), [])

        # Without the top-level admin URL, the t.me button is not an allowed
        # destination and the explicit keyboard is refused (foreign URL rule).
        request_without_admin = _request(telegram={"inline_keyboard": keyboard})
        with self.assertRaises(spl.SocialPublishError) as caught:
            spl.build_payload(request_without_admin)
        self.assertEqual(caught.exception.code, "INVALID_CHANNEL_PAYLOAD")

    def test_button_config_changes_the_bundle_key(self):
        first_request = _request()
        first_request["telegram_admin_url"] = "https://t.me/shop_admin"
        first, _ = spl.build_payload(first_request)
        second_request = _request()
        second_request["telegram_admin_url"] = "https://t.me/another_admin"
        second, _ = spl.build_payload(second_request)
        self.assertNotEqual(first["bundle_key"], second["bundle_key"])

    def test_historical_snapshot_without_buttons_stays_valid(self):
        payload, _ = spl.build_payload(_request(purchase_url=""))
        self.assertNotIn("inline_keyboard", payload["telegram"])
        self.assertEqual(validate_bundle_payload(payload), [])
        self.assertEqual(
            spl.snapshot_view(payload)["telegram"]["inline_keyboard"], [])

    def test_live_photo_and_text_refs_carry_the_keyboard(self):
        payload, _ = spl.build_payload(_request())
        keyboard = payload["telegram"]["inline_keyboard"]

        text_ref = spl._live_text_ref(payload["telegram"])
        self.assertEqual(text_ref["inline_keyboard"], keyboard)

        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "photo.jpg")
            Path(path).write_bytes(b"\xff\xd8\xff\xd9")
            photo = dict(payload["telegram"], kind="photo", media_ref=path)
            photo_ref = spl._live_send_ref(photo)
        self.assertEqual(photo_ref["kind"], "photo")
        self.assertEqual(photo_ref["inline_keyboard"], keyboard)


CLI_PATH = LOCAL / "scripts" / "social_publish_local.py"


def _cli_module():
    spec = importlib.util.spec_from_file_location("d196_publish_cli", CLI_PATH)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


class MultipartKeyboardTests(unittest.TestCase):
    """The live photo upload must carry the keyboard as JSON, not Python repr."""

    def test_multipart_reply_markup_is_a_json_field(self):
        cli = _cli_module()
        transport = cli._live_transport("123456:ABC-DEF1234ghIkl-zyx57W2P1s")
        captured = {}

        class _Response:
            status = 200

            def read(self, _size):
                return b'{"ok":true,"result":{"message_id":7}}'

            def __enter__(self):
                return self

            def __exit__(self, *_args):
                return False

        def fake_urlopen(request, timeout=0):
            captured["data"] = request.data
            captured["headers"] = dict(request.header_items())
            return _Response()

        url = "https://shoplifske.ir/p/sample-hoodie"
        admin_url = "https://t.me/shop_admin"
        with tempfile.TemporaryDirectory() as tmp:
            photo = os.path.join(tmp, "hoodie.jpg")
            Path(photo).write_bytes(b"\xff\xd8\xff\xd9")
            with mock.patch("urllib.request.urlopen", fake_urlopen):
                result = transport({
                    "method": "sendPhoto",
                    "url": "https://api.telegram.org/botX/sendPhoto",
                    "json": {
                        "chat_id": "@shoplifske",
                        "photo": photo,
                        "caption": "هودی اسپرت",
                        "reply_markup": {"inline_keyboard": [[
                            {"text": spl.WEBSITE_BUTTON_LABEL, "url": url},
                            {"text": spl.TELEGRAM_ORDER_BUTTON_LABEL,
                             "url": admin_url},
                        ]]},
                    },
                })

        self.assertEqual(result["status_code"], 200)
        data = captured["data"]
        self.assertIn(b'name="photo"; filename="hoodie.jpg"', data)
        content_type = captured["headers"].get("Content-type", "")
        self.assertTrue(content_type.startswith(
            "multipart/form-data; boundary=----d196"))

        marker = b'name="reply_markup"\r\n\r\n'
        start = data.index(marker) + len(marker)
        end = data.index(b"\r\n--", start)
        field = data[start:end].decode("utf-8")
        self.assertNotIn("'", field)
        keyboard = json.loads(field)["inline_keyboard"]
        self.assertEqual(keyboard, [[
            {"text": spl.WEBSITE_BUTTON_LABEL, "url": url},
            {"text": spl.TELEGRAM_ORDER_BUTTON_LABEL, "url": admin_url},
        ]])


if __name__ == "__main__":
    unittest.main()
