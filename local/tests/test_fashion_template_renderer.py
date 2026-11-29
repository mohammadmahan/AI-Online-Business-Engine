"""Deterministic fashion template renderer tests.

The renderer is intentionally model-free: these tests assert the
copywriting framework per channel, the SERP/character standards, the
fact discipline (nothing the seller did not state is written), contract
validity, deterministic byte-for-byte output, the CLI integration and
the absence of any provider/network import or call.
"""

from __future__ import annotations

import ast
import json
import os
import re
import subprocess
import sys
import unittest
from pathlib import Path

from canonical.ai_contracts import AI_OUTPUT_SCHEMAS, validate_ai_output
from canonical.fashion_copy import telegram_render
from canonical.fashion_template_renderer import (
    CHANNEL_ORDER,
    CHANNEL_SCHEMAS,
    FashionTemplateRenderer,
    ProductFacts,
    SEO_META_DESCRIPTION_MAX,
    SEO_META_DESCRIPTION_MIN,
    SEO_META_TITLE_MAX,
    TemplateRenderError,
    render_channel,
    render_pack,
    seo_meta_title,
)
from canonical.telegram_contracts import MAX_TEXT_CHARS

LOCAL_ROOT = Path(__file__).resolve().parents[1]
CLI = LOCAL_ROOT / "scripts" / "fashion_copy_preview.py"

SPARSE = dict(title="مانتو پاییزی", fabric_type="کرپ", season="پاییز")
FULL = dict(title="شومیز بهاری", fabric_type="کتان", season="بهار",
            color="آبی روشن", fit="سایز ۳۸ تا ۴۶")
PRODUCTS = (
    SPARSE,
    FULL,
    dict(title="ست تابستانی", fabric_type="نخ", season="تابستان",
         tone="trendy"),
    dict(title="پیراهن مجلسی", fabric_type="حریر", season="زمستان",
         color="مشکی"),
)

# Tokens that are canonical facts (or PII) and can never be authored by
# this renderer: a price, a link, a discount, a phone number, a percent.
FORBIDDEN_COPY_TOKENS = ("تومان", "ریال", "تخفیف", "http", "www.", "t.me/",
                         "0912", "%", "٪")


def _strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from _strings(item)
    elif isinstance(value, (list, tuple)):
        for item in value:
            yield from _strings(item)


def _all_text(pack) -> str:
    return "\n".join(_strings(pack.to_dict()))


def _pack(**over):
    return render_pack(**{**SPARSE, **over})


class ContractAndFrameworkTests(unittest.TestCase):

    def test_every_channel_uses_a_registered_schema(self):
        for channel in CHANNEL_ORDER:
            self.assertIn(CHANNEL_SCHEMAS[channel], AI_OUTPUT_SCHEMAS)
        self.assertEqual(
            CHANNEL_SCHEMAS,
            {
                "seo_copy": "seo_copy.v1",
                "instagram_caption": "caption_proposal.v1",
                "telegram_announcement": "telegram_announcement.v1",
            },
        )

    def test_all_rendered_payloads_are_contract_valid(self):
        for facts in PRODUCTS:
            pack = render_pack(**facts)
            for channel, payload in pack.channels.items():
                with self.subTest(product=facts["title"], channel=channel):
                    result = validate_ai_output(CHANNEL_SCHEMAS[channel],
                                                payload)
                    self.assertTrue(result["valid"], f"{channel}: {result}")

    # -- Instagram: hook + body + specs + CTA + hashtags -------------------

    def test_instagram_has_hook_body_specs_and_cta(self):
        caption = render_channel("instagram_caption", **SPARSE)["caption_fa"]
        blocks = [b for b in caption.split("\n\n") if b.strip()]
        self.assertGreaterEqual(len(blocks), 4)
        # 1. the hook opens with the product and names the season
        self.assertTrue(blocks[0].startswith("مانتو پاییزی"))
        self.assertIn("پاییز", blocks[0])
        # 2. a short body, then organised bullet specs
        self.assertIn("✨ مشخصات:", blocks[2])
        self.assertIn("• جنس: کرپ", blocks[2])
        self.assertIn("• فصل مناسب: پاییز", blocks[2])
        # 3. the caption closes with a direct CTA
        self.assertIn("دایرکت", blocks[-1])
        self.assertIn("سفارش", blocks[-1])

    def test_instagram_hashtags_are_curated_single_tokens(self):
        instagram = render_channel("instagram_caption", **SPARSE)
        tags = instagram["hashtags"]
        self.assertGreaterEqual(len(tags), 6)
        self.assertLessEqual(len(tags), 10)
        self.assertIn("#کرپ", tags)
        self.assertIn("#پاییز", tags)
        for tag in tags:
            self.assertTrue(tag.startswith("#"), tag)
            self.assertNotIn(" ", tag, f"{tag} is not a single hashtag token")
            self.assertLessEqual(len(tag), 60)

    def test_multiword_season_is_rendered_as_single_token_tags(self):
        # The demo product's season is «پاییز و زمستان»: a space would end
        # a hashtag on every platform, so the tag joins words with "_".
        facts = dict(title="دامن پلیسه میدی", fabric_type="پلی‌استر",
                     season="پاییز و زمستان")
        pack = render_pack(**facts)
        for channel in ("instagram_caption", "telegram_announcement"):
            for tag in pack.channel(channel)["hashtags"]:
                with self.subTest(channel=channel, tag=tag):
                    self.assertNotIn(" ", tag)
                    self.assertLessEqual(len(tag), 60)
        self.assertIn("#استایل_پاییز_و_زمستان",
                      pack.channel("instagram_caption")["hashtags"])
        caption = pack.channel("instagram_caption")["caption_fa"]
        self.assertIn("پاییز و زمستان", caption)
        # no adjective form exists: the styling phrase says «همین فصل»
        self.assertIn("کفش و کیف همین فصل", caption)
        self.assertNotIn("کیف پاییز و زمستان", caption)

    def test_instagram_alt_text_is_persian_and_factual(self):
        instagram = render_channel("instagram_caption", **SPARSE)
        self.assertEqual(instagram["alt_text"],
                         "مانتو پاییزی با پارچهٔ کرپ، مناسب پاییز.")
        self.assertIsNotNone(
            re.fullmatch(r"[\u0600-\u06FF\s\.،]+", instagram["alt_text"]))

    # -- Telegram: title + highlights + specs + order guide + channel ID ---

    def test_telegram_is_a_channel_ready_announcement(self):
        telegram = render_channel("telegram_announcement", **SPARSE)
        text = telegram["announcement_fa"]
        self.assertTrue(text.startswith("«مانتو پاییزی»"))
        self.assertIn("🧵 مشخصات:", text)
        self.assertIn("• جنس: کرپ", text)
        self.assertIn("🛍 راهنمای سفارش:", text)
        self.assertIn("قیمت و موجودی", text)
        self.assertNotIn("تومان", text)
        self.assertIn("آیدی", telegram["cta_fa"])
        self.assertEqual(telegram["hashtags"], ["#کرپ", "#پاییز",
                                               "#استایل_پاییزی"])

    def test_telegram_rendered_text_respects_the_channel_cap(self):
        for facts in PRODUCTS:
            payload = render_channel("telegram_announcement", **facts)
            rendered = telegram_render(payload["announcement_fa"],
                                       payload["hashtags"],
                                       payload["cta_fa"])
            with self.subTest(product=facts["title"]):
                self.assertLessEqual(len(rendered), MAX_TEXT_CHARS)

    # -- SEO: CT title + SERP description + intent keywords ----------------

    def test_seo_meta_description_fills_the_snippet(self):
        for facts in PRODUCTS:
            payload = render_channel("seo_copy", **facts)
            length = len(payload["meta_description_fa"])
            with self.subTest(product=facts["title"], length=length):
                self.assertGreaterEqual(length, SEO_META_DESCRIPTION_MIN)
                self.assertLessEqual(length, SEO_META_DESCRIPTION_MAX)

    def test_seo_meta_description_stays_in_contract_for_extreme_titles(self):
        for title in ("ع" * 200, "کت"):
            payload = render_channel("seo_copy", **{**SPARSE, "title": title})
            length = len(payload["meta_description_fa"])
            with self.subTest(title=title[:10], length=length):
                self.assertGreaterEqual(length, 50)
                self.assertLessEqual(length, 160)

    def test_seo_meta_title_is_under_sixty_chars(self):
        for facts in PRODUCTS + ({**SPARSE, "title": "ع" * 200},):
            meta_title = seo_meta_title(ProductFacts(**facts))
            with self.subTest(product=facts["title"][:12]):
                self.assertLessEqual(len(meta_title), SEO_META_TITLE_MAX)
                self.assertTrue(meta_title.strip())
        self.assertEqual(seo_meta_title(ProductFacts(**SPARSE)),
                         "مانتو پاییزی؛ کرپ مناسب پاییز")

    def test_seo_keywords_lead_with_intent_then_facts(self):
        payload = render_channel("seo_copy", **SPARSE)
        keywords = payload["seo_keywords"]
        self.assertTrue(keywords[0].startswith("استایل"))
        self.assertIn("کرپ", keywords)
        self.assertIn("پاییز", keywords)
        self.assertLessEqual(len(keywords), 15)
        for keyword in keywords:
            self.assertTrue(2 <= len(keyword) <= 40, keyword)
        self.assertNotIn("مانتو پاییزی", keywords)

    def test_seo_web_copy_repeats_the_specs_and_a_pointer(self):
        payload = render_channel("seo_copy", **SPARSE)
        web = payload["web_copy_fa"]
        self.assertGreaterEqual(len(web), 40)
        self.assertIn("مشخصات این محصول:", web)
        self.assertIn("• جنس: کرپ", web)
        self.assertIn("صفحهٔ محصول", web)
        self.assertIn("عنوان", payload["rationale"])

    # -- fact discipline ---------------------------------------------------

    def test_sparse_input_produces_no_unstated_colour_or_size(self):
        caption = render_channel("instagram_caption", **SPARSE)["caption_fa"]
        self.assertNotIn("رنگ", caption)
        self.assertNotIn("سایز و فرم", caption)
        for facts in PRODUCTS:
            text = _all_text(render_pack(**facts))
            for token in FORBIDDEN_COPY_TOKENS:
                with self.subTest(product=facts["title"], token=token):
                    self.assertNotIn(token, text)

    def test_optional_facts_appear_only_when_supplied(self):
        caption = render_channel("instagram_caption", **FULL)["caption_fa"]
        self.assertIn("• رنگ: آبی روشن", caption)
        self.assertIn("• سایز و فرم: سایز ۳۸ تا ۴۶", caption)
        sparse = render_channel("instagram_caption", **SPARSE)["caption_fa"]
        self.assertNotIn("آبی روشن", sparse)
        self.assertNotIn("۳۸", sparse)

    def test_every_supplied_fact_reaches_every_channel(self):
        pack = render_pack(**FULL)
        for channel in CHANNEL_ORDER:
            text = " ".join(_strings(pack.channel(channel)))
            for fact in ("شومیز بهاری", "کتان", "بهار", "آبی روشن",
                         "سایز ۳۸ تا ۴۶"):
                with self.subTest(channel=channel, fact=fact):
                    self.assertIn(fact, text)

    def test_notes_are_never_used_as_copy(self):
        # `notes` is free seller text, not a verified field: the renderer
        # has no such input at all, so it cannot leak into the copy.
        with self.assertRaises(TypeError):
            ProductFacts(  # type: ignore[call-arg]
                **SPARSE, notes="فرم ایستاده و دوخت تمیز")

    # -- voice, variety, determinism ---------------------------------------

    def test_tones_change_the_voice_but_not_the_facts(self):
        captions = {
            tone: render_channel("instagram_caption", **SPARSE, tone=tone)
            for tone in ("luxury", "casual", "trendy")
        }
        hooks = {tone: value["caption_fa"].split("\n\n")[0]
                 for tone, value in captions.items()}
        self.assertEqual(len(set(hooks.values())), 3, hooks)
        for tone, value in captions.items():
            with self.subTest(tone=tone):
                self.assertIn("کرپ", value["caption_fa"])
                self.assertIn("پاییز", value["caption_fa"])

    def test_channels_have_distinct_voices(self):
        pack = _pack()
        caption = pack.channel("instagram_caption")["caption_fa"]
        announcement = pack.channel("telegram_announcement")["announcement_fa"]
        self.assertNotEqual(caption, announcement)
        self.assertIn("دایرکت", caption)
        self.assertIn("🛍 راهنمای سفارش:", announcement)
        self.assertNotIn("راهنمای سفارش", caption)

    def test_different_products_produce_different_copy(self):
        first = render_pack(**SPARSE)
        second = render_pack(**{**SPARSE, "title": "پالتو زمستانی",
                                "fabric_type": "پشم", "season": "زمستان"})
        for channel in CHANNEL_ORDER:
            with self.subTest(channel=channel):
                self.assertNotEqual(
                    json.dumps(first.channel(channel), ensure_ascii=False),
                    json.dumps(second.channel(channel), ensure_ascii=False))

    def test_deterministic_across_instances(self):
        a = render_pack(**FULL).to_dict()
        b = FashionTemplateRenderer().render_all(
            ProductFacts(**FULL)).to_dict()
        self.assertEqual(a, b)
        self.assertEqual(list(a["channels"]), list(CHANNEL_ORDER))
        self.assertEqual(json.dumps(a, ensure_ascii=False),
                         json.dumps(render_pack(**FULL).to_dict(),
                                    ensure_ascii=False))


class RefusalTests(unittest.TestCase):

    def test_unknown_channel_is_refused(self):
        with self.assertRaises(TemplateRenderError):
            FashionTemplateRenderer().render("instagram_story",
                                            ProductFacts(**SPARSE))

    def test_unknown_channel_on_pack_is_refused(self):
        with self.assertRaises(TemplateRenderError):
            _pack().channel("instagram_story")

    def test_unapproved_color_is_refused_by_the_shared_guard(self):
        # «مشکیه» is a near-miss of the approved color «مشکی», not a
        # verified color. The renderer must not turn it into an exception.
        with self.assertRaises(TemplateRenderError) as ctx:
            render_pack(**{**SPARSE, "color": "مشکیه"})
        self.assertIn("not canonical", str(ctx.exception))

    def test_empty_and_multiline_attributes_are_refused(self):
        bad = (
            dict(SPARSE, title=" "),
            dict(SPARSE, title="مانتو\nپاییزی"),
            dict(SPARSE, fabric_type=""),
            dict(SPARSE, season=""),
            dict(SPARSE, color="سرمه\nای"),
            dict(SPARSE, fit="سایز\n۴۰"),
        )
        for kw in bad:
            with self.subTest(kw=kw):
                with self.assertRaises(TemplateRenderError):
                    ProductFacts(**kw).validated()

    def test_attribute_length_bounds_are_refused(self):
        for field, value in (
            ("title", "ع" * 201),
            ("fabric_type", "ک" * 61),
            ("color", "ر" * 41),
            ("fit", "ف" * 61),
            ("season", "ف" * 41),
        ):
            kw = dict(SPARSE)
            kw[field] = value
            with self.subTest(field=field):
                with self.assertRaises(TemplateRenderError):
                    ProductFacts(**kw).validated()

    def test_unknown_tone_is_refused(self):
        with self.assertRaises(TemplateRenderError):
            ProductFacts(**{**SPARSE, "tone": "playful"}).validated()

    def test_no_provider_or_network_import(self):
        path = LOCAL_ROOT / "canonical" / "fashion_template_renderer.py"
        source = path.read_text(encoding="utf-8")
        tree = ast.parse(source)
        imported = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported.update(alias.name for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imported.add(node.module)
        forbidden = {
            "requests", "urllib", "http", "socket", "subprocess",
            "canonical.ai_runtime", "canonical.ai_providers_multi",
            "canonical.ai_providers_live", "services.ollama_transport",
        }
        self.assertFalse(imported & forbidden, imported & forbidden)
        self.assertNotIn("ollama", source.lower())


class CliIntegrationTests(unittest.TestCase):
    """The B7 preview CLI renders these drafts through the mock provider."""

    def _run(self, brief):
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
        result = subprocess.run(
            [sys.executable, str(CLI)],
            input=json.dumps(brief, ensure_ascii=False),
            capture_output=True, text=True, env=env, timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout

    def test_cli_reports_mock_dry_run_with_sealed_network(self):
        document = json.loads(self._run({
            "title": "مانتو پاییزی", "fabric_type": "کرپ",
            "season": "پاییز", "notes": "فرم ایستاده", "tone": "luxury",
        }))
        self.assertEqual(document["mode"], "dry-run")
        self.assertFalse(document["persisted"])
        isolation = document["isolation"]
        self.assertEqual(isolation["provider"], "mock")
        self.assertEqual(isolation["network"], "sealed")
        self.assertEqual(isolation["database"], "not-connected")
        channels = document["briefs"][0]["channels"]
        self.assertEqual(sorted(channels), sorted(CHANNEL_ORDER))
        for entry in channels.values():
            self.assertEqual(entry["provider"], "mock")
            self.assertTrue(entry["schema_valid"])

    def test_cli_copy_is_brief_driven_and_standards_compliant(self):
        sparse = json.loads(self._run({
            "title": "مانتو پاییزی", "fabric_type": "کرپ",
            "season": "پاییز", "notes": "", "tone": "luxury",
        }))["briefs"][0]["channels"]
        caption = sparse["instagram_caption"]["draft"]["caption_fa"]
        self.assertIn("مانتو پاییزی", caption)
        self.assertIn("کرپ", caption)
        meta = sparse["seo_copy"]["draft"]["meta_description_fa"]
        self.assertTrue(SEO_META_DESCRIPTION_MIN <= len(meta)
                        <= SEO_META_DESCRIPTION_MAX, len(meta))
        self.assertLessEqual(
            sparse["telegram_announcement"]["rendered_chars"],
            sparse["telegram_announcement"]["channel_cap"])

        other = json.loads(self._run({
            "title": "پالتو زمستانی", "fabric_type": "پشم",
            "season": "زمستان", "notes": "", "tone": "trendy",
        }))["briefs"][0]["channels"]
        self.assertNotEqual(caption,
                            other["instagram_caption"]["draft"]["caption_fa"])

    def test_cli_is_byte_identical_across_runs(self):
        brief = {"title": "شومیز بهاری", "fabric_type": "کتان",
                 "season": "بهار", "notes": "", "tone": "casual"}
        self.assertEqual(self._run(brief), self._run(brief))

    def test_cli_rejects_an_unknown_brief_field(self):
        env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
        result = subprocess.run(
            [sys.executable, str(CLI)],
            input=json.dumps({"title": "مانتو", "fabric_type": "کرپ",
                              "season": "پاییز", "price": "۱۰۰۰"}),
            capture_output=True, text=True, env=env, timeout=30,
        )
        self.assertEqual(result.returncode, 2)
        self.assertIn("unknown field", result.stderr)


if __name__ == "__main__":
    unittest.main()
