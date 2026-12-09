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
    CASUAL_STYLING_TOKENS,
    CHANNEL_ORDER,
    CHANNEL_SCHEMAS,
    GARMENT_CATEGORIES,
    INSTAGRAM_BODIES,
    INSTAGRAM_BODIES_BY_CATEGORY,
    INSTAGRAM_CTAS,
    INSTAGRAM_HOOKS,
    INSTAGRAM_HOOKS_BY_CATEGORY,
    SEO_META_OPENERS_BY_CATEGORY,
    SEO_WEB_LEADS_BY_CATEGORY,
    TELEGRAM_CTAS,
    TELEGRAM_LEADS,
    TELEGRAM_LEADS_BY_CATEGORY,
    FashionTemplateRenderer,
    ProductFacts,
    _seo_meta,
    _seo_meta_candidates,
    infer_garment_category,
    SEO_META_DESCRIPTION_MAX,
    SEO_META_DESCRIPTION_MIN,
    SEO_META_TITLE_MAX,
    TONES,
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

# One fixed sample set per inferred garment class. Every entry is a
# realistic seller title so the matcher, the styling matrix and the bank
# reachability are tested on real wardrobe wording, not on invented tokens.
CATEGORY_CASES = {
    "neutral": (
        ("مانتو پاییزی", "کرپ", "پاییز"),
        ("ست تابستانی", "نخ", "تابستان"),
        ("دامن میدی", "پلی‌استر", "پاییز و زمستان"),
        ("سارافون نخی", "نخ", "تابستان"),
        ("مانتو کوتاه", "کرپ", "بهار"),
        ("پیراهن نخی", "نخ", "تابستان"),
        ("دامن بلند", "پلی‌استر", "بهار"),
        ("شال ساده", "کرپ", "پاییز"),
    ),
    "formal": (
        ("پیراهن مجلسی", "حریر", "زمستان"),
        ("لباس مجلسی", "حریر", "زمستان"),
        ("شومیز بهاری", "کتان", "بهار"),
        ("کت کتان", "کتان", "پاییز"),
        ("شومیز ابریشمی", "ابریشم", "بهار"),
        ("کت مجلسی", "کرپ", "زمستان"),
        ("ست مجلسی", "حریر", "زمستان"),
        ("شومیز حریر", "حریر", "تابستان"),
        ("بلوز مجلسی", "کرپ", "پاییز"),
    ),
    "casual": (
        ("تی‌شرت نخی", "نخ", "تابستان"),
        ("کاپشن ورزشی", "نایلون", "پاییز"),
        ("شلوار جین", "جین", "پاییز"),
        ("هودی", "نخ", "زمستان"),
        ("کاپشن کتان", "کتان", "پاییز"),
        ("تی‌شرت ساده", "نخ", "تابستان"),
        ("شلوار جین بگ", "جین", "بهار"),
        ("هودی زمستانی", "پشم", "زمستان"),
        ("سویشرت نخی", "نخ", "پاییز"),
    ),
    "seasonal": (
        ("بلوز بافت", "پشم", "زمستان"),
        ("پالتو زمستانی", "پشم", "زمستان"),
        ("بارانی کوتاه", "نایلون", "پاییز"),
        ("بافت کشمیر", "پشم", "زمستان"),
        ("بافت پشمی", "پشم", "پاییز"),
        ("پالتو بلند", "پشم", "زمستان"),
        ("بارانی", "نایلون", "پاییز"),
        ("بافت کوتاه", "نخ", "بهار"),
        ("بافتنی ساده", "پشم", "پاییز"),
    ),
    "sporty": (
        ("ست ورزشی", "نخ", "تابستان"),
        ("شلوار ورزشی", "نخ", "بهار"),
        ("لباس ورزشی", "پلی‌استر", "پاییز"),
        ("لباس اسپرت", "نخ", "تابستان"),
        ("ست تمرین", "نخ", "زمستان"),
        ("شلوار اسپرت", "پلی‌استر", "بهار"),
        ("لباس باشگاه", "نخ", "پاییز"),
        ("ست دویدن", "نخ", "تابستان"),
        ("لباس تمرین", "پلی‌استر", "زمستان"),
    ),
    "loungewear": (
        ("ست خانگی", "نخ", "تابستان"),
        ("لباس خانگی", "نخ", "زمستان"),
        ("ست راحتی", "کرپ", "بهار"),
        ("لباس راحتی", "نخ", "پاییز"),
        ("پیژامه نخی", "نخ", "زمستان"),
        ("پیژامه کتان", "کتان", "تابستان"),
        ("لباس خانگی نخی", "نخ", "بهار"),
        ("ست راحتی کتان", "کتان", "پاییز"),
        ("پیژامه ساده", "نخ", "تابستان"),
    ),
    "accessories": (
        ("کیف چرم", "چرم", "پاییز"),
        ("کفش کتان", "کتان", "بهار"),
        ("بوت چرم", "چرم", "زمستان"),
        ("کوله", "نخ", "تابستان"),
        ("اکسسوری ساده", "کرپ", "زمستان"),
        ("صندل", "چرم", "تابستان"),
        ("دمپایی", "نخ", "تابستان"),
        ("کیف دوشی", "چرم", "زمستان"),
        ("کتونی", "کتان", "پاییز"),
    ),
}
CATEGORY_TONES = ("luxury", "casual", "trendy")

# Tokens that are canonical facts (or PII) and can never be authored by
# this renderer: a price, a link, a discount, a phone number, a percent.
FORBIDDEN_COPY_TOKENS = ("تومان", "ریال", "تخفیف", "http", "www.", "t.me/",
                         "0912", "%", "٪")
# Claims/services this preview cannot support: price/link/availability,
# delivery, guarantees and any consultation or size-guide service.
UNSUPPORTED_CLAIM_TOKENS = ("ارسال", "موجودی", "موجود", "تخفیف", "رایگان",
                            "ضمانت", "لینک", "سایت", "مشاوره",
                            "راهنمای سایز", "تلفن", "آدرس")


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
        # 3. the caption closes with a direct CTA, one supported intent
        self.assertIn("دایرکت", blocks[-1])
        self.assertTrue(
            any(intent in blocks[-1]
                for intent in ("دیدن جزئیات", "ثبت سفارش", "پرسش")),
            blocks[-1])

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

    def test_max_length_fabric_still_renders_all_three_channels(self):
        # Declared max fabric (60 chars) would make a 61-char tag token,
        # over the contract's 60-char tag bound. The tag is omitted while
        # the fact stays in the copy, so the shared three-channel path and
        # the SEO fallback both succeed instead of failing closed.
        facts = {**SPARSE, "fabric_type": "پ" * 60, "season": "ص" * 40}
        pack = render_pack(**facts)
        self.assertTrue(pack.to_dict()["channels"])
        for channel in ("instagram_caption", "telegram_announcement"):
            tags = pack.channel(channel)["hashtags"]
            self.assertGreaterEqual(len(tags), 1, channel)
            self.assertTrue(all(len(tag) <= 60 for tag in tags), channel)
            self.assertNotIn("#" + "پ" * 60, tags)
        caption = pack.channel("instagram_caption")["caption_fa"]
        self.assertIn("پ" * 60, caption)
        meta = pack.channel("seo_copy")["meta_description_fa"]
        self.assertGreaterEqual(len(meta), 50)
        self.assertLessEqual(len(meta), 160)
        self.assertIn("صفحهٔ محصول", meta)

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
        # no adjective form exists: every styling phrase says «همین فصل»
        self.assertIn("همین فصل", caption)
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
        for extra in (
            {"title": "ع" * 200},
            {"title": "کت"},
            # Declared-valid maxima: a long title alone cannot fit, and
            # long fabric/season values push every full frame over 160.
            {"title": "ع" * 200, "fabric_type": "پ" * 60,
             "season": "ص" * 40},
            {"title": "مانتو", "fabric_type": "پ" * 60,
             "season": "ص" * 40},
        ):
            payload = render_channel("seo_copy", **{**SPARSE, **extra})
            meta = payload["meta_description_fa"]
            with self.subTest(extra=extra, length=len(meta)):
                self.assertGreaterEqual(len(meta), 50)
                self.assertLessEqual(len(meta), 160)
                self.assertIn("صفحهٔ محصول", meta)
                self.assertNotIn("پیام", meta)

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
        self.assertIn("سفارش", web)
        # The SEO channel is the website: ordering points at the existing
        # product page, never at a messaging channel.
        self.assertNotIn("پیام", web)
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


class VariantBankTests(unittest.TestCase):
    """Deterministic variety: stable hash selection, no randomness."""

    VARIETY_PRODUCTS = (
        dict(title="مانتو پاییزی", fabric_type="کرپ", season="پاییز"),
        dict(title="شومیز بهاری", fabric_type="کتان", season="بهار"),
        dict(title="ست تابستانی", fabric_type="نخ", season="تابستان",
             tone="trendy"),
        dict(title="پیراهن مجلسی", fabric_type="حریر", season="زمستان",
             color="مشکی"),
        dict(title="پالتو زمستانی", fabric_type="پشم", season="زمستان",
             tone="casual"),
        dict(title="دامن میدی", fabric_type="پلی‌استر",
             season="پاییز و زمستان"),
        dict(title="تی‌شرت نخی", fabric_type="نخ", season="تابستان",
             tone="casual"),
        dict(title="کاپشن ورزشی", fabric_type="نایلون", season="پاییز",
             tone="trendy"),
    )

    def _parts(self, facts):
        pack = render_pack(**facts)
        blocks = pack.channel("instagram_caption")["caption_fa"].split(
            "\n\n")
        telegram = pack.channel("telegram_announcement")
        return {
            "hook": blocks[0],
            "body": blocks[1],
            "cta": blocks[-1],
            "lead": telegram["announcement_fa"].split("\n\n")[1],
            "tg_cta": telegram["cta_fa"],
            "meta": pack.channel("seo_copy")["meta_description_fa"],
            "web": pack.channel("seo_copy")["web_copy_fa"],
        }

    def test_representative_products_show_variety(self):
        parts = [self._parts(facts) for facts in self.VARIETY_PRODUCTS]
        for slot in ("hook", "body", "cta", "lead", "tg_cta", "meta"):
            with self.subTest(slot=slot):
                self.assertGreaterEqual(
                    len({part[slot] for part in parts}), 2,
                    f"{slot} never varies across representative products")

    def test_same_brief_always_picks_the_same_variants(self):
        first = self._parts(self.VARIETY_PRODUCTS[0])
        for _ in range(3):
            self.assertEqual(
                first, self._parts(self.VARIETY_PRODUCTS[0]))

    def test_seo_copy_responds_to_tone(self):
        webs = {}
        for tone in ("luxury", "casual", "trendy"):
            parts = self._parts({**SPARSE, "tone": tone})
            webs[tone] = parts["web"]
            meta = parts["meta"]
            self.assertTrue(
                SEO_META_DESCRIPTION_MIN <= len(meta)
                <= SEO_META_DESCRIPTION_MAX, (tone, len(meta)))
        self.assertEqual(len(set(webs.values())), 3, webs)

    # Documented fixed corpus for bank reachability: 20 valid titles ×
    # tones, with varied fabrics/seasons. It is stable on purpose.
    CORPUS_TITLES = (
        "مانتو پاییزی", "شومیز بهاری", "ست تابستانی", "پیراهن مجلسی",
        "دامن میدی", "پالتو زمستانی", "تی‌شرت نخی", "کاپشن ورزشی",
        "بلوز بافت", "شلوار جین", "کت کتان", "سارافون نخی",
        "لباس مجلسی", "شومیز ابریشمی", "مانتو کوتاه", "ست ورزشی",
        "پیراهن نخی", "دامن بلند", "شال پشمی", "بلوز کشمیر",
    )
    CORPUS_FABRICS = ("کرپ", "کتان", "نخ", "حریر", "پلی‌استر", "پشم",
                      "جین")
    CORPUS_SEASONS = ("پاییز", "بهار", "تابستان", "زمستان",
                      "پاییز و زمستان")

    @staticmethod
    def _corpus():
        tones = ("luxury", "casual", "trendy")
        return [
            (title,
             VariantBankTests.CORPUS_FABRICS[i % len(VariantBankTests.CORPUS_FABRICS)],
             VariantBankTests.CORPUS_SEASONS[i % len(VariantBankTests.CORPUS_SEASONS)],
             tone)
            for i, title in enumerate(VariantBankTests.CORPUS_TITLES)
            for tone in tones
        ]

    @staticmethod
    def _selected(title, fabric, season, tone):
        channels = render_pack(title=title, fabric_type=fabric,
                               season=season, tone=tone).channels
        caption = channels["instagram_caption"]["caption_fa"].split("\n\n")
        telegram = channels["telegram_announcement"]
        return {
            "hook": caption[0],
            "body": caption[1],
            "ig_cta": caption[-1],
            "tg_lead": telegram["announcement_fa"].split("\n\n")[1],
            "tg_cta": telegram["cta_fa"],
        }

    def test_every_bank_entry_is_fact_safe_and_supported(self):
        values = ProductFacts(**FULL).template_values()
        banks = {
            "instagram_hook": INSTAGRAM_HOOKS,
            "instagram_body": INSTAGRAM_BODIES,
            "instagram_cta": INSTAGRAM_CTAS,
            "telegram_lead": TELEGRAM_LEADS,
            "telegram_cta": TELEGRAM_CTAS,
        }
        unsupported = UNSUPPORTED_CLAIM_TOKENS
        markup = re.compile(r"<[^>\n]+>|```|\*\*|&(?:nbsp|amp|lt|gt);")
        for name, bank in banks.items():
            for tone, entries in bank.items():
                for entry in entries:
                    with self.subTest(bank=name, tone=tone, entry=entry):
                        text = entry.format(**values)
                        for token in FORBIDDEN_COPY_TOKENS + unsupported:
                            self.assertNotIn(token, text)
                        self.assertIsNone(re.search(r"[A-Za-z]", text))
                        self.assertIsNone(markup.search(text))
                        self.assertFalse(
                            any(ord(ch) < 32 for ch in text), repr(text))
        for tone, entries in INSTAGRAM_CTAS.items():
            for entry in entries:
                text = entry.format(**values)
                self.assertIn("دایرکت", text)
                self.assertEqual(
                    sum(intent in text for intent in
                        ("دیدن جزئیات", "ثبت سفارش", "پرسش", "سؤال")), 1, text)
        for tone, entries in TELEGRAM_CTAS.items():
            for entry in entries:
                text = entry.format(**values)
                self.assertIn("آیدی", text)
                self.assertEqual(
                    sum(intent in text for intent in
                        ("دیدن جزئیات", "ثبت سفارش", "پرسش", "سؤال")), 1, text)

    @staticmethod
    def _sweep(category):
        """30 deterministic, non-redundant briefs per class.

        The stable hash must spread every bank entry over real briefs; the
        sweep widens the sample so a three-entry bank cannot hide a dead
        entry behind one unlucky hash.
        """
        prefix = {"neutral": "لباس", "formal": "ست مجلسی",
                  "casual": "تی‌شرت", "seasonal": "بافت",
                  "sporty": "ست ورزشی", "loungewear": "ست خانگی",
                  "accessories": "کیف"}[category]
        fabrics = ("کرپ", "نخ", "حریر", "پشم", "پلی‌استر")
        seasons = ("بهار", "تابستان", "پاییز", "زمستان")
        return [(f"{prefix} {index}", fabrics[index % len(fabrics)],
                 seasons[index % len(seasons)]) for index in range(30)]

    def test_every_instagram_and_telegram_variant_is_reachable(self):
        banks = (
            ("hook", INSTAGRAM_HOOKS, INSTAGRAM_HOOKS_BY_CATEGORY),
            ("body", INSTAGRAM_BODIES, INSTAGRAM_BODIES_BY_CATEGORY),
            ("tg_lead", TELEGRAM_LEADS, TELEGRAM_LEADS_BY_CATEGORY),
        )
        for slot, base, overrides in banks:
            for category in GARMENT_CATEGORIES:
                bank = (base if category == "neutral"
                        else overrides[category])
                for tone, entries in bank.items():
                    with self.subTest(slot=slot, category=category,
                                      tone=tone):
                        expected = set(entries)
                        reached = set()
                        for title, fabric, season in (
                            tuple(CATEGORY_CASES[category])
                            + tuple(self._sweep(category))):
                            text = self._selected(title, fabric, season,
                                                  tone)[slot]
                            values = ProductFacts(
                                title=title, fabric_type=fabric,
                                season=season).validated().template_values()
                            for entry in entries:
                                if entry.format(**values) == text:
                                    reached.add(entry)
                        self.assertEqual(reached, expected,
                                         f"unreachable {slot}/{category}/"
                                         f"{tone}: {expected - reached}")

    def test_seo_meta_banks_are_valid_and_tone_reachable(self):
        matrix = (
            ("کت", "کرپ", "پاییز"),
            ("مانتو پاییزی", "کرپ", "پاییز"),
            ("مانتو کتان بلند با یقهٔ گرد و آستین بلند", "کرپ", "پاییز"),
        )
        for tone in ("luxury", "casual", "trendy"):
            for title, fabric, season in matrix:
                values = ProductFacts(
                    title=title, fabric_type=fabric, season=season,
                    tone=tone).validated().template_values()
                candidates = _seo_meta_candidates(values)
                with self.subTest(tone=tone, title=title):
                    self.assertGreaterEqual(len(candidates), 2)
                    for candidate in candidates:
                        self.assertTrue(
                            50 <= len(candidate) <= SEO_META_DESCRIPTION_MAX,
                            (len(candidate), candidate))
                        self.assertIsNone(re.search(r"[A-Za-z]", candidate))
                        self.assertIsNone(
                            re.search(r"<[^>\n]+>|```|\*\*", candidate))
                        self.assertFalse(
                            any(ord(ch) < 32 for ch in candidate), candidate)
                        for token in (FORBIDDEN_COPY_TOKENS
                                      + UNSUPPORTED_CLAIM_TOKENS):
                            self.assertNotIn(token, candidate)
                        # SEO is a website snippet: it may point at the
                        # product page, never at a messaging action.
                        self.assertNotIn("پیام", candidate)
                        if "ثبت سفارش" in candidate:
                            self.assertIn("صفحهٔ محصول", candidate)
                    eligible = [c for c in candidates
                                if SEO_META_DESCRIPTION_MIN <= len(c)
                                <= SEO_META_DESCRIPTION_MAX]
                    self.assertGreaterEqual(len(eligible), 2)
                    meta = _seo_meta(values)
                    self.assertTrue(
                        SEO_META_DESCRIPTION_MIN <= len(meta)
                        <= SEO_META_DESCRIPTION_MAX, len(meta))
                    self.assertNotIn("پیام", meta)
                    self.assertIn(meta, candidates)
        for title, fabric, season in matrix:
            metas = {
                tone: _seo_meta(ProductFacts(
                    title=title, fabric_type=fabric, season=season,
                    tone=tone).validated().template_values())
                for tone in ("luxury", "casual", "trendy")
            }
            with self.subTest(title=title):
                self.assertEqual(len(set(metas.values())), 3, metas)


class CategoryMatrixTests(unittest.TestCase):
    """Taxonomy-aware framing: the garment class drives the wording."""

    def test_inference_is_deterministic_and_token_aware(self):
        cases = {
            "پیراهن مجلسی": "formal",
            "لباس مجلسی": "formal",
            "کت کتان": "formal",
            "شومیز بهاری": "formal",
            "کاپشن ورزشی": "casual",
            "تی‌شرت نخی": "casual",
            "هودی": "casual",
            "شلوار جین": "casual",
            "بلوز بافت": "seasonal",
            "پالتو زمستانی": "seasonal",
            "بارانی کوتاه": "seasonal",
            "مانتو پاییزی": "neutral",
            "روسری ابریشمی": "neutral",
            "ست ورزشی": "sporty",
            "لباس اسپرت": "sporty",
            "ست خانگی": "loungewear",
            "پیژامه نخی": "loungewear",
            "کیف چرم": "accessories",
            "کفش کتان": "accessories",
        }
        for title, expected in cases.items():
            with self.subTest(title=title):
                self.assertEqual(infer_garment_category(title), expected)
                self.assertEqual(infer_garment_category(title), expected)
        # «کتان» is a fabric, not the formal «کت»: whole-token matching.
        self.assertEqual(infer_garment_category("مانتو کتان"), "neutral")
        # A title naming two classes takes the strictest one.
        self.assertEqual(infer_garment_category("کت بافت"), "formal")
        # Everyday outerwear keeps its wardrobe framing even when a sport
        # word is present, so no sneaker-only styling leaks onto a coat.
        self.assertEqual(infer_garment_category("کاپشن ورزشی"), "casual")

    def test_formal_copy_has_no_casual_styling(self):
        for title, fabric, season in CATEGORY_CASES["formal"]:
            for tone in CATEGORY_TONES:
                pack = render_pack(title=title, fabric_type=fabric,
                                   season=season, tone=tone)
                text = _all_text(pack)
                with self.subTest(title=title, tone=tone):
                    for token in CASUAL_STYLING_TOKENS:
                        self.assertNotIn(token, text)
                    self.assertFalse(
                        any(word in text for word in
                            ("ست روزمره", "ست‌های روزمره", "همه‌روزه")),
                        text)
                    # Occasion framing is present instead.
                    self.assertTrue(
                        any(word in text for word in
                            ("رسمی", "مهمانی", "مناسبت")), text)

    def test_casual_copy_uses_wardrobe_wording(self):
        for title, fabric, season in CATEGORY_CASES["casual"]:
            for tone in CATEGORY_TONES:
                pack = render_pack(title=title, fabric_type=fabric,
                                   season=season, tone=tone)
                text = _all_text(pack)
                hook = pack.channel("instagram_caption")[
                    "caption_fa"].split("\n\n")[0]
                values = ProductFacts(
                    title=title, fabric_type=fabric, season=season,
                    tone=tone).validated().template_values()
                casual_hooks = {
                    entry.format(**values)
                    for entries in INSTAGRAM_HOOKS_BY_CATEGORY[
                        "casual"].values() for entry in entries}
                with self.subTest(title=title, tone=tone):
                    self.assertNotIn("رسمی", text)
                    self.assertIn(hook, casual_hooks)

    def test_seasonal_copy_uses_layering_wording(self):
        for title, fabric, season in CATEGORY_CASES["seasonal"]:
            for tone in CATEGORY_TONES:
                pack = render_pack(title=title, fabric_type=fabric,
                                   season=season, tone=tone)
                text = _all_text(pack)
                with self.subTest(title=title, tone=tone):
                    self.assertIn("لایه", text)
                    self.assertNotIn("رسمی", text)

    def test_neutral_fallback_still_renders(self):
        for title, fabric, season in CATEGORY_CASES["neutral"]:
            pack = render_pack(title=title, fabric_type=fabric,
                               season=season)
            for channel in CHANNEL_ORDER:
                with self.subTest(title=title, channel=channel):
                    self.assertTrue(pack.channel(channel))

    def test_fabric_named_in_title_is_not_repeated(self):
        # «کاپشن کتان» + «پارچهٔ کتان» reads as a copy error.
        for title, fabric, season in (
                ("کاپشن کتان", "کتان", "پاییز"),
                ("کت کتان", "کتان", "پاییز")):
            pack = render_pack(title=title, fabric_type=fabric,
                               season=season)
            text = _all_text(pack)
            with self.subTest(title=title):
                self.assertNotIn(f"پارچهٔ {fabric}", text)
                self.assertIn(f"جنس: {fabric}", text)
                self.assertIn(f"{title} مناسب {season}",
                              pack.channel("seo_copy")["web_copy_fa"])
                self.assertNotIn(
                    f"با پارچهٔ {fabric}",
                    pack.channel("instagram_caption")["alt_text"])
        # A title that does not name the fabric still names it.
        caption = render_channel("instagram_caption", **SPARSE)["caption_fa"]
        self.assertIn("کرپ", caption)
        self.assertTrue(
            "پارچهٔ کرپ" in caption or "جنس کرپ" in caption, caption)

    def test_seo_never_claims_a_size_guide(self):
        for category in GARMENT_CATEGORIES:
            for title, fabric, season in CATEGORY_CASES[category]:
                for tone in CATEGORY_TONES:
                    payload = render_channel(
                        "seo_copy", title=title, fabric_type=fabric,
                        season=season, tone=tone)
                    with self.subTest(title=title, tone=tone):
                        self.assertNotIn("راهنمای سایز",
                                         json.dumps(payload,
                                                    ensure_ascii=False))
                        self.assertNotIn("راهنمای سایز",
                                         payload["seo_keywords"])

    def test_every_category_meta_stays_in_contract(self):
        for category in GARMENT_CATEGORIES:
            for title, fabric, season in CATEGORY_CASES[category]:
                for tone in CATEGORY_TONES:
                    meta = render_channel(
                        "seo_copy", title=title, fabric_type=fabric,
                        season=season, tone=tone)["meta_description_fa"]
                    with self.subTest(title=title, tone=tone,
                                      length=len(meta)):
                        self.assertGreaterEqual(len(meta), 50)
                        self.assertLessEqual(
                            len(meta), SEO_META_DESCRIPTION_MAX)
                        self.assertIn("صفحهٔ محصول", meta)
                        self.assertNotIn("پیام", meta)

    def test_category_openers_are_complete_and_tone_reachable(self):
        for category, overrides in SEO_META_OPENERS_BY_CATEGORY.items():
            for tone, openers in overrides.items():
                self.assertEqual(len(openers), 3, (category, tone))
                self.assertIn("", openers)
                for title, fabric, season in CATEGORY_CASES[category]:
                    values = ProductFacts(
                        title=title, fabric_type=fabric, season=season,
                        tone=tone).validated().template_values()
                    for candidate in _seo_meta_candidates(values):
                        with self.subTest(category=category, tone=tone,
                                          title=title):
                            self.assertTrue(
                                50 <= len(candidate)
                                <= SEO_META_DESCRIPTION_MAX, candidate)
                            self.assertNotIn("پیام", candidate)
                            if category == "formal":
                                for token in CASUAL_STYLING_TOKENS:
                                    self.assertNotIn(token, candidate)

    def test_tone_divergence_holds_inside_every_category(self):
        for category in GARMENT_CATEGORIES:
            for title, fabric, season in CATEGORY_CASES[category]:
                hooks, metas, leads = set(), set(), set()
                for tone in CATEGORY_TONES:
                    pack = render_pack(title=title, fabric_type=fabric,
                                       season=season, tone=tone)
                    hooks.add(pack.channel("instagram_caption")[
                        "caption_fa"].split("\n\n")[0])
                    metas.add(pack.channel("seo_copy")[
                        "meta_description_fa"])
                    leads.add(pack.channel("telegram_announcement")[
                        "announcement_fa"].split("\n\n")[1])
                with self.subTest(category=category, title=title):
                    self.assertEqual(len(hooks), 3, hooks)
                    self.assertEqual(len(metas), 3, metas)
                    self.assertEqual(len(leads), 3, leads)

    def test_category_banks_and_web_leads_are_fact_safe(self):
        values = ProductFacts(**FULL).template_values()
        banks = (
            INSTAGRAM_HOOKS_BY_CATEGORY,
            INSTAGRAM_BODIES_BY_CATEGORY,
            TELEGRAM_LEADS_BY_CATEGORY,
            SEO_META_OPENERS_BY_CATEGORY,
        )
        for bank in banks:
            for category, tones in bank.items():
                for tone, entries in tones.items():
                    for entry in entries:
                        with self.subTest(category=category, tone=tone,
                                          entry=entry):
                            text = entry.format(**values)
                            for token in (FORBIDDEN_COPY_TOKENS
                                          + UNSUPPORTED_CLAIM_TOKENS):
                                self.assertNotIn(token, text)
                            self.assertIsNone(re.search(r"[A-Za-z]", text))
                            self.assertFalse(
                                any(ord(ch) < 32 for ch in text), text)
                            if category == "formal":
                                for token in CASUAL_STYLING_TOKENS:
                                    self.assertNotIn(token, text)
        for category, tones in SEO_WEB_LEADS_BY_CATEGORY.items():
            for tone, entry in tones.items():
                text = entry.format(**values)
                with self.subTest(category=category, tone=tone):
                    for token in (FORBIDDEN_COPY_TOKENS
                                  + UNSUPPORTED_CLAIM_TOKENS):
                        self.assertNotIn(token, text)
                    self.assertNotIn("پیام", text)
                    self.assertIsNone(re.search(r"[A-Za-z]", text))
                    if category == "formal":
                        for token in CASUAL_STYLING_TOKENS:
                            self.assertNotIn(token, text)


class SeasonAndToneExpansionTests(unittest.TestCase):
    """D-029/D-031 season guard + the promo/minimal tone presets."""

    def test_compound_seasons_render_on_all_channels(self):
        for season in ("بهار و تابستان", "پاییز و زمستان"):
            for tone in TONES:
                pack = render_pack(title="مانتو کتان جلو بسته",
                                   fabric_type="کتان", season=season,
                                   tone=tone)
                with self.subTest(season=season, tone=tone):
                    for channel in CHANNEL_ORDER:
                        self.assertTrue(pack.channel(channel))
                    tags = pack.channel("instagram_caption")["hashtags"]
                    expected = "#" + "_".join(season.split())
                    self.assertIn(expected, tags)
                    self.assertIn("#استایل_" + "_".join(season.split()),
                                  tags)

    def test_seeded_manto_renders_without_preview_failure(self):
        # The seeded product that used to fail with PREVIEW_FAILED.
        pack = render_pack(title="مانتو کتان جلو بسته", fabric_type="کتان",
                           season="بهار و تابستان", tone="luxury")
        meta = pack.channel("seo_copy")["meta_description_fa"]
        self.assertTrue(50 <= len(meta) <= SEO_META_DESCRIPTION_MAX, len(meta))
        self.assertIn("بهار و تابستان", meta)
        self.assertIn("#بهار_و_تابستان",
                      pack.channel("instagram_caption")["hashtags"])

    def test_promo_and_minimal_are_registered_tones(self):
        self.assertIn("promo", TONES)
        self.assertIn("minimal", TONES)
        for tone in ("promo", "minimal"):
            ProductFacts(**{**SPARSE, "tone": tone}).validated()

    def test_every_tone_has_a_distinct_hook(self):
        hooks = {
            tone: render_channel("instagram_caption", **SPARSE,
                                 tone=tone)["caption_fa"].split("\n\n")[0]
            for tone in TONES
        }
        self.assertEqual(len(set(hooks.values())), len(TONES), hooks)

    def test_promo_and_minimal_stay_fact_safe(self):
        for tone in ("promo", "minimal"):
            for facts in PRODUCTS:
                pack = render_pack(**{**facts, "tone": tone})
                text = _all_text(pack)
                with self.subTest(tone=tone, product=facts["title"]):
                    # No discount, price, link or percentage is claimed: the
                    # campaign tone frames the offer without inventing one.
                    for token in ("تخفیف", "تومان", "%", "٪"):
                        self.assertNotIn(token, text)
                    meta = pack.channel("seo_copy")[
                        "meta_description_fa"]
                    self.assertGreaterEqual(len(meta), 50)
                    self.assertLessEqual(len(meta), SEO_META_DESCRIPTION_MAX)

    def test_promo_tone_uses_offer_wording(self):
        caption = render_channel("instagram_caption", **SPARSE,
                                 tone="promo")["caption_fa"]
        self.assertIn("پیشنهاد ویژه", caption)
        minimal = render_channel("instagram_caption", **SPARSE,
                                 tone="minimal")["caption_fa"]
        self.assertNotIn("پیشنهاد ویژه", minimal)
        self.assertNotIn("تخفیف", minimal)

    def test_new_categories_pair_with_real_wardrobe_pieces(self):
        pairings = {
            "sporty": ("کتانی",),
            "loungewear": ("صندل خانگی", "شلوار خانگی", "شلوار راحتی"),
            "accessories": ("ست ساده", "لباس ساده", "ست روزمره"),
        }
        for category, pieces in pairings.items():
            title, fabric, season = CATEGORY_CASES[category][0]
            text = _all_text(render_pack(title=title, fabric_type=fabric,
                                         season=season))
            with self.subTest(category=category):
                self.assertTrue(any(piece in text for piece in pieces), text)
                # No category re-uses the pairings of another class.
                self.assertNotIn("رسمی", text)
                self.assertNotIn("لایه‌بندی را", text)

    def test_accessories_never_suggest_a_bag_to_match_a_bag(self):
        for title, fabric, season in CATEGORY_CASES["accessories"]:
            for tone in CATEGORY_TONES:
                text = _all_text(render_pack(title=title, fabric_type=fabric,
                                             season=season, tone=tone))
                with self.subTest(title=title, tone=tone):
                    self.assertNotIn("کفش و کیف", text)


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

    def test_cli_accepts_promo_tone_and_compound_season(self):
        document = json.loads(self._run({
            "title": "مانتو کتان جلو بسته", "fabric_type": "کتان",
            "season": "بهار و تابستان", "notes": "", "tone": "promo",
        }))
        channels = document["briefs"][0]["channels"]
        caption = channels["instagram_caption"]["draft"]
        self.assertTrue(caption["hashtags"])
        self.assertIn("پیشنهاد ویژه", caption["caption_fa"])
        self.assertTrue(channels["seo_copy"]["schema_valid"])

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
