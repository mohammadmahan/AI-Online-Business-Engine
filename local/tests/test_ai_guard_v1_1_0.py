"""D-172 §4.1 — Instagram caption hygiene guard + template v1.1.0.

Companion to `fashion_instagram_caption@v1.1.0`: the language, markup, CTA,
invented-fact and media_ref rules the prompt asks for are ENFORCED
deterministically here (Class B, never repaired), so a small local model
cannot satisfy the prompt and still land a draft.

Contract under test: `local/canonical/fashion_copy.py`
(`caption_text_problems`, `check_caption_hygiene`,
`FashionInstagramCaptionTask._check_divergence`).
"""

import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parent
for p in (str(LOCAL), str(LOCAL / "canonical"), str(LOCAL / "services")):
    if p not in sys.path:
        sys.path.insert(0, p)

from canonical import fashion_copy as fc  # noqa: E402
from canonical.ai_contracts import AI_OUTPUT_SCHEMAS  # noqa: E402
from canonical.ai_runtime import MockAiProvider, ModelRouter  # noqa: E402
from canonical.ai_tasks import TaskEntity  # noqa: E402
from canonical.ai_templates import TemplateRegistry  # noqa: E402

TEMPLATES = LOCAL / "templates"
TEMPLATE_ID = "fashion_instagram_caption"


def _entity(**over):
    payload = {
        "title": "پیراهن ابریشمی گل‌دار",
        "fabric_type": "ابریشم",
        "season": "بهار",
        "notes": "برش آزاد، رنگ شرابی",
        "tone": "luxury",
    }
    payload.update(over)
    return TaskEntity(kind="product", key="product-1", payload=payload)


def _payload(**over):
    payload = {
        "caption_fa": "پیراهن ابریشمی گل‌دار با رنگ شرابی برای بهار. "
                      "برای سفارش پیام دهید.",
        "hashtags": ["#ابریشم", "#بهار"],
        "alt_text": "پیراهن ابریشمی گل‌دار",
    }
    payload.update(over)
    return payload


def _problems(**over):
    return fc.check_caption_hygiene(_payload(**over), _entity(),
                                    "instagram_caption")


class LanguageAndMarkupTests(unittest.TestCase):
    def test_latin_and_html_are_both_refused(self):
        problems = _problems(
            caption_fa="پیراهن عالی <br> Great Shirt. برای سفارش پیام دهید.")
        joined = " | ".join(problems)
        self.assertTrue(problems)
        self.assertIn("Latin", joined)
        self.assertIn("markup", joined)

    def test_non_persian_script_is_refused(self):
        problems = _problems(caption_fa="پوشاک манتو برای بهار. "
                                        "برای سفارش پیام دهید.")
        self.assertTrue(any("non-Persian script" in p for p in problems),
                        problems)

    def test_pure_persian_with_cta_is_accepted(self):
        self.assertEqual(_problems(), [])

    def test_persian_digits_and_punctuation_are_allowed(self):
        self.assertEqual(
            _problems(caption_fa="پیراهن ابریشمی؛ ۲ رنگ، مناسب بهار. "
                                 "برای سفارش پیام دهید."), [])

    def test_latin_in_hashtag_or_alt_text_is_refused(self):
        self.assertTrue(_problems(hashtags=["#abrisham"]))
        self.assertTrue(_problems(alt_text="پیراهن Abrisham"))


class CallToActionTests(unittest.TestCase):
    def test_missing_cta_is_refused(self):
        problems = _problems(caption_fa="پیراهن ابریشمی گل‌دار برای بهار.")
        self.assertTrue(any("call to action" in p for p in problems),
                        problems)

    def test_cta_only_in_alt_text_does_not_count(self):
        problems = _problems(caption_fa="پیراهن ابریشمی گل‌دار برای بهار.",
                             alt_text="برای سفارش پیام دهید")
        self.assertTrue(any("call to action" in p for p in problems),
                        problems)


class InventedFactTests(unittest.TestCase):
    def test_unstated_colour_is_refused(self):
        # «سرخ» is outside the approved vocabulary — the «رنگ X» rule still
        # catches it, because a colour claim is a seller fact.
        problems = _problems(
            caption_fa="پیراهن ابریشمی با رنگ سرخ. برای سفارش پیام دهید.")
        self.assertTrue(any("colour" in p and "سرخ" in p for p in problems),
                        problems)

    def test_approved_colour_outside_the_brief_is_refused(self):
        problems = _problems(
            caption_fa="پیراهن ابریشمی مشکی برای بهار. "
                       "برای سفارش پیام دهید.")
        self.assertTrue(any("colour" in p and "مشکی" in p for p in problems),
                        problems)

    def test_colour_without_the_word_rang_is_the_known_gap(self):
        # Stated limitation: a colour asserted without «رنگ» and outside the
        # approved vocabulary («پیراهن سرخ») is not detected. Documented so
        # the gap is visible instead of silently assumed covered.
        self.assertEqual(
            _problems(caption_fa="پیراهن ابریشمی سرخ برای بهار. "
                                 "برای سفارش پیام دهید."), [])

    def test_colour_quoted_from_the_brief_is_allowed(self):
        # «شرابی» is the seller's own note — quoting is not inventing.
        self.assertEqual(_problems(), [])

    def test_colour_in_the_brief_under_another_spelling_is_allowed(self):
        # ZWNJ/space folding: «سرمه‌ای» stated, «سرمه ای» written.
        entity = _entity(notes="رنگ سرمه‌ای")
        payload = _payload(caption_fa="پیراهن با رنگ سرمه ای. "
                                      "برای سفارش پیام دهید.")
        self.assertEqual(
            fc.check_caption_hygiene(payload, entity, "instagram_caption"), [])

    def test_unstated_numeric_size_is_refused(self):
        problems = _problems(
            caption_fa="پیراهن ابریشمی در سایز 52. برای سفارش پیام دهید.")
        self.assertTrue(any("size" in p and "52" in p for p in problems),
                        problems)

    def test_media_ref_placeholder_is_refused(self):
        for placeholder in ("None", "IMAGE", "n/a"):
            problems = _problems(media_ref=placeholder)
            self.assertTrue(
                any("media_ref" in p for p in problems), (placeholder, problems))
        self.assertEqual(_problems(media_ref=""), [])


class TemplateV110Tests(unittest.TestCase):
    def setUp(self):
        self.registry = TemplateRegistry(str(TEMPLATES))

    def test_latest_template_is_selected(self):
        t = self.registry.get(TEMPLATE_ID)
        self.assertEqual(t["version"], "v1.2.0")
        self.assertIn("v1.0.0", self.registry.versions(TEMPLATE_ID))
        self.assertIn("v1.1.0", self.registry.versions(TEMPLATE_ID))

    def test_v110_binds_the_registered_contract(self):
        t = self.registry.get(TEMPLATE_ID)
        self.assertEqual(t["schema_id"], "caption_proposal.v1")
        self.assertEqual(t["response_contract"],
                         AI_OUTPUT_SCHEMAS["caption_proposal.v1"])
        self.assertEqual(len(t["template_hash"]), 64)

    def test_v110_prompt_carries_the_hard_rules(self):
        text = self.registry.get(TEMPLATE_ID)["prompt_text"]
        for snippet in ("لاتین", "تایلندی", "ویتنامی", "HTML",
                        "سفارش پیام دهید", "media_ref", "خروجی نمونه",
                        "هیچ علامت # یا فهرست هشتگ در متن caption_fa",
                        "فقط از ویژگی‌های داده‌شده در ورودی",
                        "بدون استثنا باید با یک خط پایانیِ دعوت به خرید",
                        "کد تخفیف", "ارسال رایگان", "قیمت",
                        "سبک ظاهری، طرح یا مزیت",
                        "کد لحن: {tone}", "{tone_guidance}", "{context}"):
            self.assertIn(snippet, text)

    def test_v100_is_still_loadable_and_unchanged(self):
        old = self.registry.get(TEMPLATE_ID, "v1.0.0")
        self.assertEqual(old["version"], "v1.0.0")
        self.assertNotIn("media_ref را خالی بگذار", old["prompt_text"])


class SanitizerTests(unittest.TestCase):
    def test_caption_sanitizer_strips_thai_vietnamese_and_latin(self):
        cleaned = fc.sanitize_persian_caption(
            "پالتو زمستانی فوتر บ ไทย và thoải Perfect\n\n"
            "برش آزاد و مناسب استفاده روزانه.\n\n"
            "برای سفارش پیام دهید.")
        self.assertEqual(
            cleaned,
            "پالتو زمستانی فوتر\n\n"
            "برش آزاد و مناسب استفاده روزانه.\n\n"
            "برای سفارش پیام دهید.")
        self.assertIsNone(fc._LEAK_SCRIPT_RE.search(cleaned))

    def test_hashtag_sanitizer_joins_words_and_keeps_persian(self):
        self.assertEqual(
            fc.sanitize_hashtags([
                "#شومیز تابستانی", "  پالتو_زمستانی ", "#Shirt",
                "บ", "شومیز_تابستانی", "", "پاییز__زمستان",
            ]),
            ["#شومیز_تابستانی", "پالتو_زمستانی", "پاییز_زمستان"])

    def test_payload_sanitizer_cleans_alt_text_too(self):
        payload = {
            "caption_fa": "شال گرم زمستانه. برای سفارش پیام دهید.",
            "hashtags": ["#شال گرم"],
            "alt_text": "شال گرم บ ไทย thoải",
            "media_ref": "",
        }
        cleaned = fc.sanitize_instagram_caption_payload(payload)
        self.assertEqual(cleaned["hashtags"], ["#شال_گرم"])
        self.assertEqual(cleaned["alt_text"], "شال گرم")
        self.assertEqual(cleaned["media_ref"], "")

    def test_sanitizer_drops_dangling_prepositions(self):
        self.assertEqual(
            fc.sanitize_persian_caption(
                "بهترین انتخابی برایyou است. برای you هم مناسب است."),
            "بهترین انتخابی است. هم مناسب است.")

    def test_payload_sanitizer_appends_cta_when_missing(self):
        payload = {
            "caption_fa": "شال گرم زمستانه",
            "hashtags": ["شال_گرم"],
            "alt_text": "شال گرم زمستانه",
            "media_ref": "",
        }
        cleaned = fc.sanitize_instagram_caption_payload(payload)
        self.assertTrue(cleaned["caption_fa"].endswith(fc.DEFAULT_PERSIAN_CTA))
        self.assertIn("ثبت سفارش", cleaned["caption_fa"])

    def test_payload_sanitizer_keeps_existing_cta(self):
        payload = {"caption_fa": "شال گرم زمستانه. برای سفارش پیام دهید.",
                   "hashtags": [], "alt_text": "شال گرم", "media_ref": ""}
        cleaned = fc.sanitize_instagram_caption_payload(payload)
        self.assertEqual(cleaned["caption_fa"], payload["caption_fa"])

    def test_alt_text_foreign_leakage_no_longer_fails_task(self):
        payload = _payload(
            caption_fa="پیراهن ابریشمی برای بهار. برای سفارش پیام دهید.",
            alt_text="پیراهن บ ابریشمی برای بهار",
        )
        provider = MockAiProvider(responses={
            "caption_proposal.v1": json.dumps(payload, ensure_ascii=False)})
        task = fc.FashionInstagramCaptionTask(ModelRouter({"mock": provider}))
        rep = task.run(_entity(), mode="dry-run")
        self.assertTrue(rep.ok, rep.divergences)
        self.assertEqual(rep.proposal.payload["alt_text"],
                         "پیراهن ابریشمی برای بهار")


class EndToEndTests(unittest.TestCase):
    def _task(self, payload):
        provider = MockAiProvider(responses={
            "caption_proposal.v1": json.dumps(payload, ensure_ascii=False)})
        return fc.FashionInstagramCaptionTask(ModelRouter({"mock": provider}))

    def test_compliant_caption_passes(self):
        rep = self._task(_payload()).run(_entity(), mode="dry-run")
        self.assertTrue(rep.ok, rep.divergences)

    def test_latin_caption_is_sanitized_before_guards(self):
        rep = self._task(_payload(
            caption_fa="پیراهن ابریشمی Perfect برای بهار. "
                       "برای سفارش پیام دهید.")).run(_entity(), mode="dry-run")
        self.assertTrue(rep.ok, rep.divergences)
        self.assertNotIn("Perfect", rep.proposal.payload["caption_fa"])

    def test_foreign_script_leakage_is_sanitized(self):
        rep = self._task(_payload(
            caption_fa="شومیز لینن خنک برای تابستان و thoảiتی. "
                       "برای سفارش پیام دهید.",
            hashtags=["#شومیز_ تابستانی", "#บ_shirt", "لینن"],
        )).run(_entity(), mode="dry-run")
        self.assertTrue(rep.ok, rep.divergences)
        payload = rep.proposal.payload
        self.assertNotIn("thoải", payload["caption_fa"])
        self.assertEqual(payload["hashtags"], ["#شومیز_تابستانی", "لینن"])

    def test_missing_cta_is_appended_before_guards(self):
        rep = self._task(_payload(
            caption_fa="پیراهن ابریشمی گل‌دار برای بهار.")).run(
                _entity(), mode="dry-run")
        self.assertTrue(rep.ok, rep.divergences)
        self.assertTrue(
            rep.proposal.payload["caption_fa"].endswith(fc.DEFAULT_PERSIAN_CTA))

    def test_other_channels_are_not_affected(self):
        # The hygiene guard is Instagram-only: the Telegram task keeps its
        # own contract/guards and does not require a caption CTA.
        payload = {"announcement_fa": "مانتو پاییزی جدید رسید؛ پارچه کرپ نرم.",
                   "hashtags": ["#پاییز"], "cta_fa": "پیام دهید"}
        provider = MockAiProvider(responses={
            "telegram_announcement.v1": json.dumps(payload,
                                                   ensure_ascii=False)})
        rep = fc.FashionTelegramTask(ModelRouter({"mock": provider})).run(
            _entity(), mode="dry-run")
        self.assertTrue(rep.ok, rep.divergences)


if __name__ == "__main__":
    unittest.main()
