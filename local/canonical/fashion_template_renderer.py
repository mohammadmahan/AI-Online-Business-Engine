"""Deterministic fashion copy renderer — no provider, no model, no network.

This module is the non-AI sibling of the Phase 4 copywriting engine. It
takes verified product facts and writes the three approved copy
contracts with an e-commerce framework (hook → body → specs → CTA):

    seo_copy               -> seo_copy.v1
    instagram_caption      -> caption_proposal.v1
    telegram_announcement  -> telegram_announcement.v1

IMPORTANT: nothing here is AI-generated. There is no model, no prompt
and no provider: the sentences are fixed templates and the only
variability is the seller's own facts plus the tone preset. This module
is deterministic, offline and byte-for-byte reproducible.

Frameworks (roadmap §4.1 copy quality):

  - Instagram: an opening HOOK chosen by the tone preset, a short BODY,
    organised bullet SPECS (fabric / season / colour / fit — each bullet
    only when the seller stated it), a direct CTA (direct message /
    order) and a curated Persian fashion HASHTAG set.
  - Telegram: a channel-friendly title + lead, quick specs, an order
    guide (steps, price/stock guidance, the channel's own ID) and the
    CTA. Plain text only: no parse_mode is assumed.
  - SEO: a high-CTR meta TITLE (≤60 chars), a SERP-length meta
    DESCRIPTION built to land in 140–160 chars, a long-form web copy
    with the same specs, and intent keywords.

FACT DISCIPLINE — the renderer never invents a product fact. It never
states a price, a link, a discount code, a size, a colour, a fit, a
fabric or a benefit the caller did not supply. Optional facts (colour,
fit) are omitted — with their bullet and their sentence — when absent,
never rendered as an empty string or as a placeholder. The only claims
in the copy are the supplied facts; the rest is an explicit pointer to
the product page or an order instruction.

Outputs are checked against the SAME registered contracts and the SAME
shared vocabulary guard as the AI path. A bad colour or other unapproved
tag is refused rather than rendered, so this path cannot become a way to
smuggle new vocabulary into a proposal.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict, dataclass
from typing import Dict, List, Tuple

from canonical.ai_contracts import validate_ai_output
from canonical.ai_tasks import check_hashtag_vocabulary
from canonical.telegram_contracts import MAX_TEXT_CHARS
from canonical.fashion_copy import telegram_render

CHANNEL_ORDER: Tuple[str, ...] = (
    "seo_copy",
    "instagram_caption",
    "telegram_announcement",
)
CHANNEL_SCHEMAS: Dict[str, str] = {
    "seo_copy": "seo_copy.v1",
    "instagram_caption": "caption_proposal.v1",
    "telegram_announcement": "telegram_announcement.v1",
}

TONES: Tuple[str, ...] = ("luxury", "casual", "trendy", "promo",
                         "minimal")
DEFAULT_TONE = "luxury"

# --- garment categories (deterministic title matcher) ------------------------
#
# The copy must fit the garment class: an evening dress may never be styled
# for an everyday set. The class is inferred from the seller's own title
# with a fixed keyword matcher — no model, no guesswork — and an ordinary
# title that names no known class falls back to neutral apparel framing.
#
# Keywords are matched as WHOLE tokens after zero-width joiners are
# removed: «کت» matches «کت کتان» but not «کتان».
GARMENT_CATEGORIES: Tuple[str, ...] = (
    "formal",
    "seasonal",
    "casual",
    "sporty",
    "loungewear",
    "accessories",
    "neutral",
)
GARMENT_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "formal": ("مجلسی", "کت", "شومیز", "کراوات", "کتوشلوار"),
    "seasonal": ("بافت", "بافتنی", "پالتو", "بارانی"),
    "casual": ("کاپشن", "تیشرت", "هودی", "جین", "شلوارک", "سویشرت"),
    "sporty": ("ورزشی", "اسپرت", "ورزش", "تمرین", "دویدن", "باشگاه"),
    "loungewear": ("راحتی", "خانگی", "پیژامه", "لباسخواب"),
    "accessories": ("اکسسوری", "کیف", "کفش", "کوله", "کتونی", "صندل",
                    "بوت", "دمپایی"),
}
# Priority is fixed: the stricter framing wins when a title names more than
# one class (e.g. «کت بافت» is styled as formal, never as everyday, and
# «کاپشن ورزشی» keeps the everyday outerwear framing).
GARMENT_PRIORITY: Tuple[str, ...] = ("formal", "seasonal", "casual",
                                     "sporty", "loungewear", "accessories")
NEUTRAL_CATEGORY = "neutral"

# Styling words that do not fit a formal garment. Every formal bank entry
# is free of them, and a dedicated test enforces that.
CASUAL_STYLING_TOKENS: Tuple[str, ...] = ("روزمره", "بپوش و برو",
                                          "همه‌روزه")

# SEO targets (roadmap §4.1): a SERP meta description that fills the
# snippet, and a title that does not get truncated in the SERP.
SEO_META_DESCRIPTION_MIN = 140
SEO_META_DESCRIPTION_MAX = 160
SEO_META_TITLE_MAX = 60

# --- tone-driven copy blocks (deterministic, Persian only) --------------------
#
# Every block is either (a) a supplied fact, (b) a styling / ordering
# instruction, or (c) a pointer to the product page. No block asserts a
# quality, a comfort level, a fit or any other benefit the seller did
# not state.

#
# Each tone owns a small bank of interchangeable blocks. A bank entry is
# still a fact-safe template: it may only restate supplied facts, give a
# styling/ordering instruction, or point at the product page / DM / the
# channel's own ID. There is no price, link, discount, delivery,
# availability or size-service claim in any of them.
#
# VARIETY WITHOUT RANDOMNESS: `_stable_variant_index` hashes the canonical,
# validated facts plus the channel and slot name, so the same brief always
# selects the same entry (byte-identical replay), while different products
# spread across the bank.

INSTAGRAM_HOOKS: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "{title}؛ انتخابی ساده و هماهنگ برای {season}.",
        "{title}؛ با پارچهٔ {fabric_type}، انتخابی آرام برای {season}.",
        "{title}؛ یک انتخاب ساده برای {season}.",
    ),
    "casual": (
        "{title}؛ همان چیزی که برای {season} می‌خواستی.",
        "{title} برای {season}؛ یک ست ساده.",
        "{title}؛ همان انتخابی که برای {season} کم داشتی.",
    ),
    "trendy": (
        "{title}؛ برای {season} به‌روز باش و همین را بردار.",
        "{title}؛ استایل {season_style} را با همین کامل کن.",
        "{title}؛ برای {season}، یک ست متفاوت ببند.",
    ),
    "promo": (
        "{title}؛ پیشنهاد ویژهٔ {season}.",
        "{title}؛ با پارچهٔ {fabric_type}، پیشنهاد ویژه برای {season}.",
        "{title}؛ همین حالا، پیشنهاد ویژهٔ {season}.",
    ),
    "minimal": (
        "{title}؛ {season}.",
        "{title}؛ انتخاب {season}.",
        "{title}؛ ساده و هماهنگ با {season}.",
    ),
}
INSTAGRAM_BODIES: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "پارچهٔ {fabric_type} را با کفش و کیف {season_style} ست کن.",
        "پارچهٔ {fabric_type} را با کفش و کیف {season_style} هماهنگ کن.",
        "جنس {fabric_type} را برای ست‌های {season_style} انتخاب کن.",
    ),
    "casual": (
        "پارچهٔ {fabric_type} برای روزهای {season_style}؛ بپوش، ست کن "
        "و برو.",
        "پارچهٔ {fabric_type} برای روزهای {season_style}؛ یک ست ساده ببند.",
        "با پارچهٔ {fabric_type}، ست کردن برای {season_style} ساده است.",
    ),
    "trendy": (
        "پارچهٔ {fabric_type} را با استایل {season_style} ترکیب کن.",
        "پارچهٔ {fabric_type} را با استایل {season_style} ترکیب کن و متمایز شو.",
        "برای ست‌های {season_style}، پارچهٔ {fabric_type} را انتخاب کن.",
    ),
    "promo": (
        "پارچهٔ {fabric_type} را با کفش و کیف {season_style} ست کن و همین "
        "مدل را بردار.",
        "برای روزهای {season_style}، پارچهٔ {fabric_type} را بردار.",
        "این مدل را برای {season} در نظر بگیر.",
    ),
    "minimal": (
        "جنس {fabric_type}.",
        "این مدل با پارچهٔ {fabric_type}.",
        "انتخاب ساده برای روزهای {season_style}.",
    ),
}

# CTA banks differ by USER INTENT, not word order: view the product
# details, start an order, or ask a general product question. Every intent
# uses only the destination the preview already has (Instagram DM or the
# Telegram channel ID); there is no literal URL, size/colour consultation
# or other service in any entry.
INSTAGRAM_CTAS: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "برای دیدن جزئیات، به دایرکت پیام دهید.",
        "برای ثبت سفارش، به دایرکت پیام دهید.",
        "اگر پرسشی دربارهٔ این محصول دارید، در دایرکت پیام دهید.",
    ),
    "casual": (
        "برای دیدن جزئیات، دایرکت پیام بده.",
        "برای ثبت سفارش، دایرکت پیام بده.",
        "پرسشی داری؟ در دایرکت پیام بده.",
    ),
    "trendy": (
        "برای دیدن جزئیات، همین حالا دایرکت بده.",
        "برای ثبت سفارش، همین حالا دایرکت بده.",
        "سؤالت را دربارهٔ این محصول در دایرکت پیام بده.",
    ),
    "promo": (
        "برای دیدن جزئیات این پیشنهاد، دایرکت بده.",
        "برای ثبت سفارش این پیشنهاد، دایرکت بده.",
        "برای ثبت سفارش، در دایرکت پیام بده.",
    ),
    "minimal": (
        "برای دیدن جزئیات، دایرکت بده.",
        "برای ثبت سفارش، دایرکت بده.",
        "برای پرسش، دایرکت بده.",
    ),
}
# Leads use `{fabric_part}` (" با پارچهٔ <fabric>" or ""): the fabric is
# named only when the title does not already name it.
TELEGRAM_LEADS: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "برای {season}{fabric_part}؛ یک ست ساده.",
        "برای {season}{fabric_part}؛ یک انتخاب آرام.",
        "برای {season}؛ با یک ست ساده.",
    ),
    "casual": (
        "برای روزهای {season}؛ بپوش و ست کن.",
        "برای {season}؛ یک ست ساده ببند.",
        "برای {season}{fabric_part}؛ ست روزمره.",
    ),
    "trendy": (
        "استایل {season_style} را با همین ست کامل کن.",
        "برای {season}{fabric_part}؛ به‌روز بمان.",
        "ست {season_style} را با همین کامل کن.",
    ),
    "promo": (
        "برای {season}{fabric_part}؛ پیشنهاد ویژه.",
        "برای {season}؛ پیشنهاد ویژه.",
        "برای {season}{fabric_part}؛ همین را بردار.",
    ),
    "minimal": (
        "برای {season}؛ انتخاب ساده.",
        "برای {season}{fabric_part}؛ ساده.",
        "برای {season}؛ همین مدل.",
    ),
}
TELEGRAM_CTAS: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "برای دیدن جزئیات، به آیدی همین کانال پیام دهید.",
        "برای ثبت سفارش، به آیدی همین کانال پیام دهید.",
        "پرسش‌هایتان دربارهٔ این محصول را به آیدی همین کانال "
        "پیام دهید.",
    ),
    "casual": (
        "برای دیدن جزئیات، به آیدی کانال پیام بده.",
        "برای ثبت سفارش، به آیدی کانال پیام بده.",
        "سؤالت را دربارهٔ این محصول به آیدی کانال پیام بده.",
    ),
    "trendy": (
        "برای دیدن جزئیات، همین حالا به آیدی کانال پیام بده.",
        "برای ثبت سفارش، همین حالا به آیدی کانال پیام بده.",
        "پرسشت را دربارهٔ این محصول به آیدی کانال پیام بده.",
    ),
    "promo": (
        "برای دیدن جزئیات این پیشنهاد، به آیدی کانال پیام بده.",
        "برای ثبت سفارش این پیشنهاد، به آیدی کانال پیام بده.",
        "برای ثبت سفارش پیشنهاد، به آیدی کانال پیام بده.",
    ),
    "minimal": (
        "برای دیدن جزئیات، به آیدی همین کانال پیام بده.",
        "برای ثبت سفارش، به آیدی همین کانال پیام بده.",
        "برای پرسش، به آیدی همین کانال پیام بده.",
    ),
}

# --- category-specific styling matrix ---------------------------------------
#
# `INSTAGRAM_HOOKS` (and the other base banks) are the NEUTRAL framing and
# stay the fallback for any garment the matcher cannot classify. A category
# override exists only where neutral wording would be wrong:
#
#   formal   — a garment for an occasion must never be styled "for
#              everyday sets", so every entry uses occasion wording.
#   casual   — everyday outerwear is styled with real wardrobe pieces
#              (jeans, trainers), not with occasion wording.
#   seasonal — knitwear and coats are styled as layers.
#
# Each override keeps the same fact discipline as the base banks.
INSTAGRAM_HOOKS_BY_CATEGORY: Dict[str, Dict[str, Tuple[str, ...]]] = {
    "formal": {
        "luxury": (
            "{title}؛ انتخابی آرام برای مناسبت‌های {season_style}.",
            "{title}؛ با پارچهٔ {fabric_type}، برای مناسبت‌های {season_style}.",
            "{title}؛ یک انتخاب رسمی برای {season}.",
        ),
        "casual": (
            "{title}؛ برای {season}، همان انتخاب رسمی که می‌خواستی.",
            "{title}؛ برای مناسبت‌های {season}، یک انتخاب رسمی داری.",
            "{title}؛ برای {season}، انتخاب رسمی و ساده.",
        ),
        "trendy": (
            "{title}؛ برای {season}، استایل رسمی را با همین کامل کن.",
            "{title}؛ برای مناسبت‌های {season_style}، همین را بردار.",
            "{title}؛ برای {season}، یک ست رسمی متفاوت ببند.",
        ),
    },
    "casual": {
        "luxury": (
            "{title}؛ انتخابی ساده برای روزهای {season_style}.",
            "{title}؛ با پارچهٔ {fabric_type}، برای روزهای {season_style}.",
            "{title}؛ یک انتخاب روزمره برای {season_style}.",
        ),
        "casual": (
            "{title}؛ همان چیزی که برای روزهای {season} می‌خواستی.",
            "{title} برای {season}؛ یک ست روزمره ببند.",
            "{title}؛ همان انتخابی که برای {season} کم داشتی.",
        ),
        "trendy": (
            "{title}؛ برای {season} به‌روز باش و همین را بردار.",
            "{title}؛ استایل {season_style} را با همین کامل کن.",
            "{title}؛ برای {season}، یک ست متفاوت ببند.",
        ),
    },
    "seasonal": {
        "luxury": (
            "{title}؛ انتخابی هماهنگ برای {season}.",
            "{title}؛ با پارچهٔ {fabric_type}، برای روزهای {season_style}.",
            "{title}؛ یک انتخاب لایه‌ای برای {season}.",
        ),
        "casual": (
            "{title}؛ همان چیزی که برای {season} می‌خواستی.",
            "{title} برای {season}؛ یک لایهٔ ساده.",
            "{title}؛ برای {season}، همین را بردار.",
        ),
        "trendy": (
            "{title}؛ برای {season}، لایه‌بندی را با همین کامل کن.",
            "{title}؛ استایل {season_style} را با همین لایه کامل کن.",
            "{title}؛ برای {season}، یک ست لایه‌ای ببند.",
        ),
    },
    "sporty": {
        "luxury": (
            "{title}؛ انتخابی ساده برای تمرین و روزهای {season_style}.",
            "{title}؛ با پارچهٔ {fabric_type}، همراه تمرین‌های {season_style}.",
            "{title}؛ یک انتخاب اسپرت برای {season}.",
        ),
        "casual": (
            "{title}؛ همان چیزی که برای تمرین می‌خواستی.",
            "{title} برای {season}؛ یک ست ورزشی ساده.",
            "{title}؛ برای تمرین، همین را بردار.",
        ),
        "trendy": (
            "{title}؛ برای تمرین {season_style}، همین را بردار.",
            "{title}؛ ست اسپرت {season_style} را با همین کامل کن.",
            "{title}؛ برای {season}، یک ست ورزشی متفاوت ببند.",
        ),
    },
    "loungewear": {
        "luxury": (
            "{title}؛ انتخابی ساده برای خانه و روزهای {season_style}.",
            "{title}؛ با پارچهٔ {fabric_type}، برای وقت خانه.",
            "{title}؛ یک انتخاب خانگی برای {season}.",
        ),
        "casual": (
            "{title}؛ همان چیزی که برای خانه می‌خواستی.",
            "{title} برای {season}؛ یک ست خانگی ساده.",
            "{title}؛ برای وقت خانه، همین را بردار.",
        ),
        "trendy": (
            "{title}؛ برای {season}، ست خانگی را با همین کامل کن.",
            "{title}؛ ست خانگی {season_style} را با همین کامل کن.",
            "{title}؛ برای {season}، یک ست خانگی متفاوت ببند.",
        ),
    },
    "accessories": {
        "luxury": (
            "{title}؛ انتخابی ساده برای تکمیل ست {season_style}.",
            "{title}؛ با پارچهٔ {fabric_type}، برای ست {season_style}.",
            "{title}؛ یک انتخاب هماهنگ برای {season}.",
        ),
        "casual": (
            "{title}؛ همان چیزی که برای تکمیل ست می‌خواستی.",
            "{title} برای {season}؛ یک تکمیل ساده.",
            "{title}؛ همین را به ست {season_style} اضافه کن.",
        ),
        "trendy": (
            "{title}؛ برای {season}، ست را با همین کامل کن.",
            "{title}؛ ست {season_style} را با همین تکمیل کن.",
            "{title}؛ برای {season}، یک ست متفاوت ببند.",
        ),
    },
}
INSTAGRAM_BODIES_BY_CATEGORY: Dict[str, Dict[str, Tuple[str, ...]]] = {
    "formal": {
        "luxury": (
            "پارچهٔ {fabric_type} را با کفش و کیف رسمی ست کن.",
            "جنس {fabric_type} را برای مناسبت‌های {season_style} انتخاب کن.",
            "این مدل را با کفش و کیف رسمی هماهنگ کن.",
        ),
        "casual": (
            "پارچهٔ {fabric_type} برای مناسبت‌های {season_style}؛ "
            "یک ست رسمی ببند.",
            "این مدل را برای مهمانی با کفش و کیف رسمی ست کن.",
            "پارچهٔ {fabric_type} را با کفش و کیف رسمی هماهنگ کن.",
        ),
        "trendy": (
            "پارچهٔ {fabric_type} را با استایل رسمی {season_style} "
            "ترکیب کن.",
            "این مدل را با کفش و کیف رسمی ترکیب کن و متمایز شو.",
            "برای ست رسمی {season_style}، پارچهٔ {fabric_type} را "
            "انتخاب کن.",
        ),
    },
    "casual": {
        "luxury": (
            "پارچهٔ {fabric_type} را با کفش و کیف {season_style} ست کن.",
            "جنس {fabric_type} را برای روزهای {season_style} انتخاب کن.",
            "این مدل را با شلوار جین و کفش ساده هماهنگ کن.",
        ),
        "casual": (
            "پارچهٔ {fabric_type} برای روزهای {season_style}؛ بپوش، "
            "ست کن و برو.",
            "این مدل را با شلوار جین ست کن و بپوش.",
            "با پارچهٔ {fabric_type}، ست کردن برای {season_style} "
            "ساده است.",
        ),
        "trendy": (
            "پارچهٔ {fabric_type} را با استایل {season_style} ترکیب کن.",
            "این مدل را با کفش و کیف {season_style} ترکیب کن و "
            "متمایز شو.",
            "این مدل را با شلوار جین و کفش {season_style} ست کن.",
        ),
    },
    "seasonal": {
        "luxury": (
            "پارچهٔ {fabric_type} را با کت و شال {season_style} هماهنگ کن.",
            "جنس {fabric_type} را برای لایه‌بندی {season_style} انتخاب کن.",
            "این مدل را زیر کت یا روی شومیز بپوش.",
        ),
        "casual": (
            "پارچهٔ {fabric_type} برای روزهای {season_style}؛ بپوش و "
            "ست کن.",
            "این مدل را با کت بپوش و لایه کن.",
            "با پارچهٔ {fabric_type}، لایه‌بندی برای {season_style} "
            "ساده است.",
        ),
        "trendy": (
            "پارچهٔ {fabric_type} را با لایه‌های {season_style} ترکیب کن.",
            "این مدل را با کت و شال {season_style} ترکیب کن و متمایز شو.",
            "برای ست‌های {season_style}، پارچهٔ {fabric_type} را لایه کن.",
        ),
    },
    "sporty": {
        "luxury": (
            "این مدل را با کتانی و شلوار ورزشی ست کن.",
            "این مدل را برای تمرین با کتانی هماهنگ کن.",
            "این مدل را با یک ست اسپرت ساده ترکیب کن.",
        ),
        "casual": (
            "این مدل را با کتانی بپوش و برو تمرین.",
            "این مدل را با شلوار ورزشی ست کن.",
            "برای باشگاه، همین مدل را با کتانی بردار.",
        ),
        "trendy": (
            "این مدل را با کتانی {season_style} ترکیب کن.",
            "ست اسپرت {season_style} را با همین کامل کن.",
            "این مدل را با کتانی و سویشرت ست کن و متمایز شو.",
        ),
    },
    "loungewear": {
        "luxury": (
            "این مدل را با صندل خانگی ست کن.",
            "این مدل را با شلوار راحتی هماهنگ کن.",
            "این مدل را برای وقت خانه انتخاب کن.",
        ),
        "casual": (
            "این مدل را با صندل خانگی بپوش.",
            "این مدل را با شلوار خانگی ست کن.",
            "برای خانه، همین مدل را بردار.",
        ),
        "trendy": (
            "این مدل را با صندل خانگی {season_style} ترکیب کن.",
            "ست خانگی {season_style} را با همین کامل کن.",
            "این مدل را با صندل خانگی و شلوار ساده ست کن.",
        ),
    },
    "accessories": {
        "luxury": (
            "این مدل را با یک ست ساده هماهنگ کن.",
            "این مدل را با لباس ساده ست کن.",
            "این مدل را برای تکمیل ست {season_style} انتخاب کن.",
        ),
        "casual": (
            "این مدل را با لباس ساده ست کن و برو.",
            "این مدل را به ست روزمره اضافه کن.",
            "این مدل را با یک ست ساده ببند.",
        ),
        "trendy": (
            "این مدل را با ست {season_style} ترکیب کن.",
            "این مدل را با ست {season_style} ترکیب کن و متمایز شو.",
            "برای ست {season_style}، همین مدل را انتخاب کن.",
        ),
    },
}
TELEGRAM_LEADS_BY_CATEGORY: Dict[str, Dict[str, Tuple[str, ...]]] = {
    "formal": {
        "luxury": (
            "برای {season}{fabric_part}؛ یک ست رسمی.",
            "برای {season}{fabric_part}؛ برای مناسبت‌های رسمی.",
            "برای {season}؛ یک انتخاب رسمی.",
        ),
        "casual": (
            "برای {season}؛ یک ست رسمی ببند.",
            "برای {season}{fabric_part}؛ با کفش رسمی.",
            "برای {season}؛ همین مدل را برای مهمانی بردار.",
        ),
        "trendy": (
            "استایل رسمی {season_style} را با همین ست کامل کن.",
            "برای {season}{fabric_part}؛ ست رسمی ببند.",
            "برای مناسبت‌های {season_style}، همین را بردار.",
        ),
    },
    "casual": {
        "luxury": (
            "برای روزهای {season}؛ با یک ست ساده.",
            "برای {season}{fabric_part}؛ یک ست ساده.",
            "برای {season}؛ یک انتخاب ساده.",
        ),
        "casual": (
            "برای روزهای {season}؛ بپوش و ست کن.",
            "برای {season}؛ یک ست روزمره ببند.",
            "برای {season}{fabric_part}؛ ست روزمره.",
        ),
        "trendy": (
            "استایل {season_style} را با همین ست کامل کن.",
            "برای {season}{fabric_part}؛ به‌روز بمان.",
            "ست {season_style} را با همین کامل کن.",
        ),
    },
    "seasonal": {
        "luxury": (
            "برای {season}{fabric_part}؛ یک ست لایه‌ای.",
            "برای {season}{fabric_part}؛ برای لایه‌بندی.",
            "برای {season}؛ یک ست لایه‌ای.",
        ),
        "casual": (
            "برای روزهای {season}؛ بپوش و لایه کن.",
            "برای {season}؛ یک لایهٔ ساده ببند.",
            "برای {season}{fabric_part}؛ با لایه‌ها ست کن.",
        ),
        "trendy": (
            "استایل {season_style} را با همین لایه کامل کن.",
            "برای {season}{fabric_part}؛ لایه‌بندی کن.",
            "ست {season_style} را با همین لایه کامل کن.",
        ),
    },
    "sporty": {
        "luxury": (
            "برای {season}{fabric_part}؛ یک ست اسپرت.",
            "برای {season}؛ یک انتخاب اسپرت.",
            "برای {season}{fabric_part}؛ همراه تمرین.",
        ),
        "casual": (
            "برای {season}؛ یک ست ورزشی ببند.",
            "برای {season}{fabric_part}؛ با کتانی.",
            "برای {season}؛ همین را برای باشگاه بردار.",
        ),
        "trendy": (
            "ست اسپرت {season_style} را با همین کامل کن.",
            "برای {season}{fabric_part}؛ به‌روز بمان.",
            "برای {season}؛ یک ست ورزشی متفاوت ببند.",
        ),
    },
    "loungewear": {
        "luxury": (
            "برای {season}{fabric_part}؛ یک ست خانگی.",
            "برای {season}{fabric_part}؛ برای وقت خانه.",
            "برای {season}؛ یک انتخاب خانگی.",
        ),
        "casual": (
            "برای {season}؛ یک ست خانگی ببند.",
            "برای {season}{fabric_part}؛ با صندل خانگی.",
            "برای {season}؛ همین را برای خانه بردار.",
        ),
        "trendy": (
            "ست خانگی {season_style} را با همین کامل کن.",
            "برای {season}{fabric_part}؛ ست خانگی ببند.",
            "برای {season}؛ یک ست خانگی متفاوت ببند.",
        ),
    },
    "accessories": {
        "luxury": (
            "برای {season}{fabric_part}؛ یک تکمیل ست.",
            "برای {season}{fabric_part}؛ یک اکسسوری هماهنگ.",
            "برای {season}؛ یک انتخاب هماهنگ.",
        ),
        "casual": (
            "برای {season}؛ ست را با همین تکمیل کن.",
            "برای {season}{fabric_part}؛ یک تکمیل ساده.",
            "برای {season}؛ همین را به ست اضافه کن.",
        ),
        "trendy": (
            "ست {season_style} را با همین تکمیل کن.",
            "برای {season}{fabric_part}؛ به‌روز بمان.",
            "برای {season}؛ یک تکمیل متفاوت ببند.",
        ),
    },
}
SEO_WEB_LEADS_BY_CATEGORY: Dict[str, Dict[str, str]] = {
    "formal": {
        "luxury": "این {title}{fabric_part} برای {season} و "
                  "مناسبت‌های رسمی انتخاب شده است.",
        "casual": "این {title}{fabric_part} برای {season} و مهمانی "
                  "است؛ یک ست رسمی ببند.",
        "trendy": "برای {season}، {title}{fabric_part} را برای ست "
                  "رسمی بردار.",
    },
    "casual": {
        "luxury": "این {title}{fabric_part} برای روزهای "
                  "{season_style} انتخاب شده است.",
        "casual": "این {title}{fabric_part} برای {season} است؛ یک ست "
                  "روزمره ببند.",
        "trendy": "برای {season}، {title}{fabric_part} را بردار و "
                  "متفاوت ست کن.",
    },
    "seasonal": {
        "luxury": "این {title}{fabric_part} برای {season} و "
                  "لایه‌بندی انتخاب شده است.",
        "casual": "این {title}{fabric_part} برای {season} است؛ یک ست "
                  "لایه‌ای ببند.",
        "trendy": "برای {season}، {title}{fabric_part} را برای "
                  "لایه‌بندی بردار.",
    },
    "sporty": {
        "luxury": "این {title}{fabric_part} برای {season} و تمرین "
                  "انتخاب شده است.",
        "casual": "این {title}{fabric_part} برای {season} است؛ یک ست "
                  "ورزشی ببند.",
        "trendy": "برای {season}، {title}{fabric_part} را برای تمرین "
                  "بردار.",
    },
    "loungewear": {
        "luxury": "این {title}{fabric_part} برای {season} و وقت خانه "
                  "انتخاب شده است.",
        "casual": "این {title}{fabric_part} برای {season} است؛ یک ست "
                  "خانگی ببند.",
        "trendy": "برای {season}، {title}{fabric_part} را برای ست "
                  "خانگی بردار.",
    },
    "accessories": {
        "luxury": "این {title}{fabric_part} برای {season} و تکمیل ست "
                  "انتخاب شده است.",
        "casual": "این {title}{fabric_part} برای {season} است؛ یک ست "
                  "ساده ببند.",
        "trendy": "برای {season}، {title}{fabric_part} را برای تکمیل "
                  "ست بردار.",
    },
}
SEO_WEB_LEADS: Dict[str, str] = {
    "luxury": "این {title}{fabric_part} برای {season} انتخاب شده است.",
    "casual": "این {title}{fabric_part} برای {season} است؛ یک ست "
              "ساده ببند.",
    "trendy": "برای {season}، {title}{fabric_part} را بردار و متفاوت "
              "ست کن.",
    "promo": "{title}{fabric_part}؛ پیشنهاد ویژهٔ {season}.",
    "minimal": "این {title}{fabric_part} برای {season} است.",
}

# SEO meta frames are composed from a tone-specific opener and a shared
# workflow closer, plus the title/fabric/season head. The empty opener is
# deliberate: long titles need a shorter frame to stay inside 140–160.
# Openers are styling instructions and closers point at the existing
# product page / order flow only.
SEO_META_OPENERS: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "",
        "ست‌کردن آن با کفش و کیف ساده است. ",
        "برای ست‌های روزمره، آن را با کفش و کیف هماهنگ کن. ",
    ),
    "casual": (
        "",
        "برای روزهای {season_style}، یک ست ساده ببند. ",
        "آن را با کفش و کیف ست کن و بپوش. ",
    ),
    "trendy": (
        "",
        "برای ست {season_style}، همین را بردار. ",
        "استایل {season_style} را با همین کامل کن. ",
    ),
    "promo": (
        "",
        "برای این پیشنهاد ویژه، همین مدل را بردار. ",
        "پیشنهاد ویژهٔ {season_style} را با یک ست ساده کامل کن. ",
    ),
    "minimal": (
        "",
        "انتخاب ساده‌ای برای روزهای {season_style}. ",
        "همین مدل برای روزهای {season_style} کافی است. ",
    ),
}
SEO_META_OPENERS_BY_CATEGORY: Dict[
        str, Dict[str, Tuple[str, ...]]] = {
    "formal": {
        "luxury": (
            "",
            "ست‌کردن آن با کفش و کیف رسمی ساده است. ",
            "برای مناسبت‌های {season_style}، آن را با کفش و کیف "
            "هماهنگ کن. ",
        ),
        "casual": (
            "",
            "برای مناسبت‌های {season_style}، یک ست رسمی ببند. ",
            "آن را با کفش و کیف رسمی ست کن. ",
        ),
        "trendy": (
            "",
            "برای ست رسمی {season_style}، همین را بردار. ",
            "استایل رسمی {season_style} را با همین کامل کن. ",
        ),
    },
    "casual": {
        "luxury": (
            "",
            "ست‌کردن آن با کفش و کیف {season_style} ساده است. ",
            "برای روزهای {season_style}، آن را با کفش و کیف هماهنگ کن. ",
        ),
        "casual": (
            "",
            "برای روزهای {season_style}، یک ست ساده ببند. ",
            "آن را با شلوار جین و کفش ست کن و بپوش. ",
        ),
        "trendy": (
            "",
            "برای ست {season_style}، همین را بردار. ",
            "استایل {season_style} را با همین کامل کن. ",
        ),
    },
    "seasonal": {
        "luxury": (
            "",
            "ست‌کردن آن با کت و شال ساده است. ",
            "برای لایه‌بندی {season_style}، آن را با کت هماهنگ کن. ",
        ),
        "casual": (
            "",
            "برای روزهای {season_style}، یک لایه ببند. ",
            "آن را با کت و شال ست کن و بپوش. ",
        ),
        "trendy": (
            "",
            "برای ست {season_style}، همین لایه را بردار. ",
            "لایه‌بندی {season_style} را با همین کامل کن. ",
        ),
    },
    "sporty": {
        "luxury": (
            "",
            "ست‌کردن آن با کتانی ساده است. ",
            "برای تمرین، آن را با کتانی هماهنگ کن. ",
        ),
        "casual": (
            "",
            "برای روزهای {season_style}، یک ست ورزشی ببند. ",
            "آن را با کتانی و شلوار ورزشی ست کن. ",
        ),
        "trendy": (
            "",
            "برای ست اسپرت {season_style}، همین را بردار. ",
            "ست اسپرت {season_style} را با همین کامل کن. ",
        ),
    },
    "loungewear": {
        "luxury": (
            "",
            "ست‌کردن آن با صندل خانگی ساده است. ",
            "برای وقت خانه، آن را با صندل هماهنگ کن. ",
        ),
        "casual": (
            "",
            "برای روزهای {season_style}، یک ست خانگی ببند. ",
            "آن را با صندل خانگی ست کن. ",
        ),
        "trendy": (
            "",
            "برای ست خانگی {season_style}، همین را بردار. ",
            "ست خانگی {season_style} را با همین کامل کن. ",
        ),
    },
    "accessories": {
        "luxury": (
            "",
            "تکمیل ست با آن ساده است. ",
            "برای ست {season_style}، آن را با لباس ساده هماهنگ کن. ",
        ),
        "casual": (
            "",
            "برای روزهای {season_style}، ست را با همین ببند. ",
            "آن را به یک ست ساده اضافه کن. ",
        ),
        "trendy": (
            "",
            "برای ست {season_style}، همین را بردار. ",
            "ست {season_style} را با همین کامل کن. ",
        ),
    },
}
SEO_META_CLOSERS: Tuple[str, ...] = (
    "مشخصات کامل این محصول را در صفحهٔ محصول ببینید و سفارش را "
    "از همان‌جا ثبت کنید.",
    "مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید و "
    "سفارش را از همان‌جا ثبت کنید.",
    "مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید و "
    "سفارش را همان‌جا ثبت کنید.",
    "مشخصات کامل را در صفحهٔ محصول ببینید و سفارش را همان‌جا ثبت "
    "کنید.",
    "مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید.",
    "مشخصات کامل را در صفحهٔ محصول ببینید.",
    "جزئیات این محصول را در صفحهٔ محصول ببینید.",
)

# Curated Persian fashion tags. These are topical words, not product
# facts: the shared vocabulary guard still runs over every one of them,
# and a tag naming an approved term must match it exactly. A hashtag is
# ONE token — multi-word tags are joined with an underscore.
INSTAGRAM_CURATED_TAGS: Tuple[str, ...] = (
    "پوشاک",
    "استایل",
    "خرید_پوشاک",
    "فروشگاه_پوشاک",
    "مد_ایرانی",
)
# Intent keywords are what a shopper searches. There is no size-guide
# service behind this preview, so no size-guide keyword is claimed (D-188).
SEO_INTENT_KEYWORDS: Tuple[str, ...] = (
    "خرید پوشاک",
)

SEO_TITLE_TEMPLATE = "{title}؛ {fabric_type} مناسب {season}"
SEO_RATIONALE = (
    "متن فقط از فیلدهای تأییدشدهٔ محصول (عنوان، جنس پارچه، فصل و رنگ در "
    "صورت اعلام) ساخته شده و با قلاب، مشخصات و فراخوان خرید چیده شده "
    "است؛ هیچ ویژگی اعلام‌نشده‌ای به متن اضافه نشده."
)
TELEGRAM_ORDER_GUIDE = (
    "🛍 راهنمای سفارش:\n"
    "• رنگ و سایز موردنظرتان را در پیام بنویسید\n"
    "• نام، نشانی و شمارهٔ تماس را بفرستید\n"
    "• سفارش پس از تأیید در همین کانال ثبت می‌شود\n"
    "💰 قیمت و موجودی: در پیام به کانال اعلام می‌شود"
)


class TemplateRenderError(ValueError):
    """Invalid facts or a template result that violates a canonical rule."""

    failure_class = "B"


@dataclass(frozen=True)
class ProductFacts:
    """The verified facts this renderer is allowed to use.

    `title`, `fabric_type` and `season` are required. `color` and `fit`
    are optional: when the seller did not state them, every sentence and
    bullet that would name them is dropped, never rendered empty.
    `tone` selects a deterministic voice (never model-chosen).
    """

    title: str
    fabric_type: str
    season: str
    color: str = ""
    fit: str = ""
    tone: str = DEFAULT_TONE

    def validated(self) -> "ProductFacts":
        clean: Dict[str, str] = {}
        for name, raw, minimum, maximum in (
            ("title", self.title, 2, 200),
            ("fabric_type", self.fabric_type, 2, 60),
            ("season", self.season, 1, 40),
            ("color", self.color, 0, 40),
            ("fit", self.fit, 0, 60),
        ):
            if not isinstance(raw, str):
                raise TemplateRenderError(
                    f"{name} must be a string, got {type(raw).__name__}")
            value = raw.strip()
            if len(value) < minimum:
                raise TemplateRenderError(
                    f"{name} is required (min {minimum} chars)")
            if len(value) > maximum:
                raise TemplateRenderError(
                    f"{name} exceeds {maximum} chars ({len(value)})")
            if any(ord(ch) < 32 for ch in value):
                raise TemplateRenderError(
                    f"{name} must be a single-line attribute")
            clean[name] = value
        tone = str(self.tone or "").strip().lower()
        if tone not in TONES:
            raise TemplateRenderError(
                f"unknown tone {self.tone!r}; presets: {list(TONES)}")
        return ProductFacts(
            title=clean["title"],
            fabric_type=clean["fabric_type"],
            season=clean["season"],
            color=clean["color"],
            fit=clean["fit"],
            tone=tone,
        )

    def template_values(self) -> Dict[str, str]:
        values = asdict(self.validated())
        values["category"] = infer_garment_category(values["title"])
        # A fabric already named in the title is not repeated as
        # «با پارچهٔ ...»: the phrase is empty and the sentence stays
        # grammatical.
        values["fabric_part"] = (
            "" if _fabric_in_title(values)
            else f" با پارچهٔ {values['fabric_type']}")
        values["season_adj"] = _season_adjective(values["season"])
        # A season that has no adjective form (multi-word «پاییز و زمستان»)
        # is referred to as «همین فصل» instead of being spliced into a
        # phrase where an adjective belongs.
        values["season_style"] = (
            values["season_adj"]
            if values["season_adj"] != values["season"]
            else "همین فصل")
        return values


@dataclass(frozen=True)
class RenderedPack:
    """All three deterministic channel payloads for one product."""

    facts: ProductFacts
    channels: Dict[str, Dict]

    def channel(self, name: str) -> Dict:
        try:
            return dict(self.channels[name])
        except KeyError as exc:
            raise TemplateRenderError(
                f"unknown channel {name!r}; channels: {list(CHANNEL_ORDER)}"
            ) from exc

    def to_dict(self) -> Dict:
        return {
            "facts": asdict(self.facts),
            "channels": {name: dict(self.channels[name])
                         for name in CHANNEL_ORDER},
        }


def _title_tokens(text: str) -> List[str]:
    """Lowercased words of a title, with joiners removed.

    «تی‌شرت» becomes «تیشرت» so the fixed keyword still matches; splitting
    keeps «کتان» away from the formal keyword «کت» (whole-token match).
    """
    joined = text.replace("\u200c", "").replace("\u200d", "")
    return [token for token in re.split(r"[^\w]+", joined.lower())
            if token]


def infer_garment_category(title: str) -> str:
    """Map a seller title to one garment class, or neutral.

    Deterministic: fixed keyword lists, fixed priority, no model and no
    randomness. A title that names no known class gets neutral apparel
    framing instead of a guess.
    """
    tokens = set(_title_tokens(title))
    for category in GARMENT_PRIORITY:
        if tokens.intersection(GARMENT_KEYWORDS[category]):
            return category
    return NEUTRAL_CATEGORY


def _season_adjective(season: str) -> str:
    """«پاییز» -> «پاییزی» (the only derivation the templates use).

    A season that is already adjectival, too long or multi-word is used
    unchanged, so the copy never mangles an unusual value.
    """
    value = season.strip()
    if not value or len(value) > 12 or " " in value or value.endswith("ی"):
        return value
    return f"{value}ی"


def _stable_variant_index(values: Dict[str, str], channel: str,
                          slot: str, size: int) -> int:
    """Deterministic bank index for one channel/slot.

    The hash covers ONLY canonical validated facts (title, fabric, season,
    colour, fit, tone) plus the channel and slot name. No randomness, no
    clock, no process state: the same brief always picks the same entry, so
    output stays byte-identical, while different products spread across the
    bank. Not cryptographic; only a stable selector.
    """
    material = json.dumps(
        {key: values[key] for key in
         ("title", "fabric_type", "season", "color", "fit", "tone",
          "category")},
        ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    seed = f"b7|{channel}|{slot}|{material}".encode("utf-8")
    return int.from_bytes(hashlib.sha256(seed).digest()[:8], "big") % size


def _bank(base: Dict[str, Tuple[str, ...]],
          overrides: Dict[str, Dict[str, Tuple[str, ...]]],
          values: Dict[str, str]) -> Tuple[str, ...]:
    """Category override for this tone, else the neutral base bank."""
    category_bank = overrides.get(values["category"], {})
    return category_bank.get(values["tone"], base[values["tone"]])


def _fabric_in_title(values: Dict[str, str]) -> bool:
    """True when the title already names the fabric («کاپشن کتان»).

    Repeating it as «پارچهٔ کتان» reads as a copy error, so fabric-naming
    sentences are dropped for such briefs and a non-fabric sentence is
    chosen instead. The fact still appears in the spec bullets.
    """
    fabric = values["fabric_type"].replace("\u200c", "")
    title = values["title"].replace("\u200c", "")
    return bool(fabric) and fabric in title


def _pick(bank: Tuple[str, ...], values: Dict[str, str], channel: str,
          slot: str) -> str:
    if _fabric_in_title(values):
        without_fabric = tuple(entry for entry in bank
                               if "{fabric_type}" not in entry)
        bank = without_fabric or bank
    return bank[_stable_variant_index(values, channel, slot, len(bank))]


def _clip_words(text: str, limit: int) -> str:
    """Trim to `limit` chars on a word boundary (deterministic)."""
    clean = " ".join(text.split())
    if len(clean) <= limit:
        return clean
    cut = clean[:limit]
    head = cut.rsplit(" ", 1)[0] if " " in cut else cut
    return head.rstrip("،؛:.-") or clean[:limit]


HASHTAG_MAX_CHARS = 60


def _tag(value: str) -> str:
    # A hashtag is ONE token: a multi-word fact such as the season
    # «پاییز و زمستان» is joined with underscores, never emitted with a
    # space (a space ends the tag on every platform).
    token = "_".join(value.split())
    return token if token.startswith("#") else f"#{token}"


def _bounded_tags(raw_tags: List[str], limit: int) -> List[str]:
    """Contract-valid tags, in order, at most `limit`.

    A supplied fact whose tag token is longer than the 60-character
    contract is omitted (the fact itself still appears in the copy), not
    truncated: cutting a word would publish a different, unapproved term.
    Every remaining tag is still checked by the vocabulary guard.
    """
    tags: List[str] = []
    for raw in _unique(raw_tags):
        tag = _tag(raw)
        if len(tag) <= HASHTAG_MAX_CHARS:
            tags.append(tag)
        if len(tags) == limit:
            break
    return tags


def _unique(values: List[str]) -> List[str]:
    seen: List[str] = []
    for value in values:
        if value and value not in seen:
            seen.append(value)
    return seen


def _season_tag(values: Dict[str, str]) -> str:
    return "استایل_" + "_".join(values["season_adj"].split())


def _spec_bullets(values: Dict[str, str]) -> List[str]:
    """Quick specs — only the facts that were supplied."""
    bullets = [f"• جنس: {values['fabric_type']}",
               f"• فصل مناسب: {values['season']}"]
    if values["color"]:
        bullets.append(f"• رنگ: {values['color']}")
    if values["fit"]:
        bullets.append(f"• سایز و فرم: {values['fit']}")
    return bullets


def _headline(values: Dict[str, str]) -> str:
    """H1 / meta title. The fabric is not repeated when the title has it."""
    if _fabric_in_title(values):
        return f"{values['title']} مناسب {values['season']}"
    return SEO_TITLE_TEMPLATE.format(**values)


def seo_meta_title(facts: ProductFacts) -> str:
    """High-CTR meta title, always ≤60 characters (roadmap §4.1)."""
    values = facts.validated().template_values()
    full = _headline(values)
    if len(full) <= SEO_META_TITLE_MAX:
        return full
    body = f"{values['title']}؛ {values['fabric_type']}"
    if len(body) <= SEO_META_TITLE_MAX:
        return body
    return _clip_words(values["title"], SEO_META_TITLE_MAX - 1) + "…"


def _seo_keywords(values: Dict[str, str]) -> List[str]:
    # Installed intent keywords FIRST (what a shopper searches), then the
    # verified facts. Each entry must fit the contract's 40-char bound.
    candidates = [f"استایل {values['season_adj']}"] + list(
        SEO_INTENT_KEYWORDS) + [values["fabric_type"], values["season"]]
    keywords = [value for value in _unique(candidates)
                if 2 <= len(value) <= 40]
    if not keywords:
        raise TemplateRenderError("no verified attribute fits a SEO keyword")
    return keywords


def _seo_meta_candidates(values: Dict[str, str]) -> List[str]:
    """Every complete meta frame for these validated facts and tone.

    Each frame is `head + tone opener + shared closer`. Openers and closers
    are complete sentences; nothing is ever cut or padded. The empty
    opener exists so a long title still has a short enough frame.
    """
    colour = f" و رنگ {values['color']}" if values["color"] else ""
    fabric = ("" if _fabric_in_title(values)
              else f" با پارچهٔ {values['fabric_type']}")
    head = (f"«{values['title']}»{fabric}"
            f"{colour} برای {values['season']}؛ ")
    openers = SEO_META_OPENERS_BY_CATEGORY.get(values["category"], {}).get(
        values["tone"], SEO_META_OPENERS[values["tone"]])
    candidates = [
        head + opener.format(**values) + closer
        for opener in openers
        for closer in SEO_META_CLOSERS
    ]
    # Only a title too long for every full frame is shortened, on a word
    # boundary; the sentence itself stays complete.
    candidates.append(
        f"«{_clip_words(values['title'], 40)}»{fabric}"
        f"{colour} برای {values['season']}؛ "
        "مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید.")
    # Every returned frame is contract-valid on its own (50–160 chars);
    # over-long combinations are dropped, never cut.
    frames = [c for c in candidates
              if 50 <= len(c) <= SEO_META_DESCRIPTION_MAX]
    # An extreme but declared-valid brief (long title AND long fabric AND
    # long season) can overshoot every full frame, including the clipped-
    # title one. Facts are then shortened/omitted rather than invented or
    # cut mid-word, so the contract still has a frame to choose from.
    if not frames:
        short_title = _clip_words(values["title"], 40)
        ladder = (
            f"«{short_title}»{fabric}"
            f"{colour} برای {values['season']}؛ مشخصات کامل و جزئیات "
            "این محصول را در صفحهٔ محصول ببینید.",
            f"«{short_title}»{fabric}؛ "
            "مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید.",
            f"«{short_title}»؛ مشخصات کامل و جزئیات این محصول را در "
            "صفحهٔ محصول ببینید.",
        )
        # Most-informative first: keep the fabric (a required field) for
        # as long as the frame fits, then fall back to title + pointer.
        frames = [c for c in ladder
                  if 50 <= len(c) <= SEO_META_DESCRIPTION_MAX][:1]
    return frames


def _seo_meta(values: Dict[str, str]) -> str:
    """SERP meta description: prefer 140–160 chars, always 50–160.

    Frames that would overshoot the snippet are excluded, never cut; the
    eligible frames are chosen from by the stable variant hash, so products
    and tones do not all receive the same meta description.
    """
    candidates = _seo_meta_candidates(values)
    preferred = [c for c in candidates
                 if SEO_META_DESCRIPTION_MIN <= len(c)
                 <= SEO_META_DESCRIPTION_MAX]
    if preferred:
        return preferred[_stable_variant_index(
            values, "seo_copy", "meta", len(preferred))]
    # No candidate fills the snippet: choose among the frames that still
    # satisfy the contract (50–160) rather than cutting a word.
    fitting = [c for c in candidates
               if 50 <= len(c) <= SEO_META_DESCRIPTION_MAX]
    if not fitting:
        raise TemplateRenderError(
            "SEO meta description does not fit the 50–160 character contract")
    fitting.sort(key=len, reverse=True)
    return fitting[_stable_variant_index(
        values, "seo_copy", "meta-fallback", len(fitting))]


def _render_seo(values: Dict[str, str]) -> Dict:
    bullets = "\n".join(_spec_bullets(values))
    category_leads = SEO_WEB_LEADS_BY_CATEGORY.get(values["category"], {})
    lead = category_leads.get(values["tone"],
                              SEO_WEB_LEADS[values["tone"]]).format(**values)
    web_copy = (
        f"{_headline(values)}\n\n"
        f"{lead} مشخصات همین محصول و جزئیات آن را در صفحهٔ محصول "
        "بررسی کنید و سفارش را از همان صفحه ثبت کنید.\n\n"
        f"مشخصات این محصول:\n{bullets}"
    )
    return {
        "meta_description_fa": _seo_meta(values),
        "web_copy_fa": web_copy,
        "seo_keywords": _seo_keywords(values),
        "rationale": SEO_RATIONALE,
    }


def _instagram_hashtags(values: Dict[str, str]) -> List[str]:
    tags = [values["fabric_type"], values["season"], _season_tag(values)]
    tags += list(INSTAGRAM_CURATED_TAGS)
    return _bounded_tags(tags, 10)


def _render_instagram(values: Dict[str, str]) -> Dict:
    tone = values["tone"]
    blocks = [
        _pick(_bank(INSTAGRAM_HOOKS, INSTAGRAM_HOOKS_BY_CATEGORY, values),
              values, "instagram_caption", "hook").format(**values),
        _pick(_bank(INSTAGRAM_BODIES, INSTAGRAM_BODIES_BY_CATEGORY, values),
              values, "instagram_caption", "body").format(**values),
        "✨ مشخصات:\n" + "\n".join(_spec_bullets(values)),
        _pick(INSTAGRAM_CTAS[tone], values,
              "instagram_caption", "cta").format(**values),
    ]
    return {
        "caption_fa": "\n\n".join(blocks),
        "hashtags": _instagram_hashtags(values),
        "alt_text": (
            f"{values['title']}، مناسب {values['season']}."
            if _fabric_in_title(values) else
            f"{values['title']} با پارچهٔ {values['fabric_type']}، "
            f"مناسب {values['season']}."),
    }


def _render_telegram(values: Dict[str, str]) -> Dict:
    tone = values["tone"]
    announcement = "\n\n".join([
        f"«{values['title']}»",
        _pick(_bank(TELEGRAM_LEADS, TELEGRAM_LEADS_BY_CATEGORY, values),
              values, "telegram_announcement", "lead").format(**values),
        "🧵 مشخصات:\n" + "\n".join(_spec_bullets(values)),
        TELEGRAM_ORDER_GUIDE,
    ])
    return {
        "announcement_fa": announcement,
        "hashtags": _bounded_tags(
            [values["fabric_type"], values["season"],
             _season_tag(values)], 30),
        "cta_fa": _pick(TELEGRAM_CTAS[tone], values,
                        "telegram_announcement", "cta").format(**values),
    }


_RENDERERS = {
    "seo_copy": _render_seo,
    "instagram_caption": _render_instagram,
    "telegram_announcement": _render_telegram,
}


class FashionTemplateRenderer:
    """Pure, deterministic renderer for the three fashion copy channels."""

    def render(self, channel: str, facts: ProductFacts) -> Dict:
        if channel not in _RENDERERS:
            raise TemplateRenderError(
                f"unknown channel {channel!r}; channels: {list(CHANNEL_ORDER)}")
        clean = facts.validated()
        values = clean.template_values()
        payload = _RENDERERS[channel](values)
        self._validate(channel, payload, values)
        return payload

    def render_all(self, facts: ProductFacts) -> RenderedPack:
        clean = facts.validated()
        channels = {
            name: self.render(name, clean) for name in CHANNEL_ORDER
        }
        return RenderedPack(facts=clean, channels=channels)

    def _validate(self, channel: str, payload: Dict,
                  values: Dict[str, str]) -> None:
        schema_id = CHANNEL_SCHEMAS[channel]
        result = validate_ai_output(schema_id, payload)
        if not result.get("valid"):
            raise TemplateRenderError(
                f"{channel}: rendered payload violates {schema_id}: "
                f"{result.get('errors')}")

        if channel == "seo_copy":
            tags = payload.get("seo_keywords") or []
            noun = "keyword"
        else:
            tags = payload.get("hashtags") or []
            noun = "hashtag"
        # Merchant facts pass in BOTH their raw and their hashtag-token
        # form: a compound season («بهار و تابستان») is published as ONE
        # tag token («بهار_و_تابستان»), and that token is still the
        # merchant's own stated season — not invented vocabulary. The
        # derived «استایل_…» tag is composed only from that fact.
        allow = [values["fabric_type"], values["season"],
                 _tag(values["fabric_type"]).lstrip("#"),
                 _tag(values["season"]).lstrip("#"),
                 _season_tag(values)]
        divergences = check_hashtag_vocabulary(
            tags, channel=channel, noun=noun,
            # Title and notes are not vocabulary exceptions. The approved
            # color registry (or exact approved term) must vouch for color.
            allow=allow,
        )
        if values["color"]:
            # The colour is written into the copy, not into a tag, so it is
            # guarded explicitly: the approved colour registry (or an exact
            # approved term) must vouch for it. A near-miss such as «مشکیه»
            # is refused rather than published.
            divergences += check_hashtag_vocabulary(
                [values["color"]], channel=channel, noun="color")
        if divergences:
            raise TemplateRenderError(
                f"{channel}: rendered vocabulary is not canonical: "
                + "; ".join(divergences))

        if channel == "telegram_announcement":
            rendered = telegram_render(
                payload["announcement_fa"], payload["hashtags"],
                payload.get("cta_fa", ""))
            if len(rendered) > MAX_TEXT_CHARS:
                raise TemplateRenderError(
                    f"telegram: rendered text is {len(rendered)} chars, "
                    f"over the channel cap {MAX_TEXT_CHARS}")


def render_channel(channel: str, *, title: str, fabric_type: str,
                   season: str, color: str = "", fit: str = "",
                   tone: str = DEFAULT_TONE) -> Dict:
    """Convenience wrapper for one channel."""
    return FashionTemplateRenderer().render(
        channel, ProductFacts(title=title, fabric_type=fabric_type,
                              season=season, color=color, fit=fit,
                              tone=tone))


def render_pack(*, title: str, fabric_type: str, season: str,
                color: str = "", fit: str = "",
                tone: str = DEFAULT_TONE) -> RenderedPack:
    """Convenience wrapper for all three channels."""
    return FashionTemplateRenderer().render_all(
        ProductFacts(title=title, fabric_type=fabric_type, season=season,
                     color=color, fit=fit, tone=tone))


__all__ = [
    "CASUAL_STYLING_TOKENS",
    "CHANNEL_ORDER",
    "CHANNEL_SCHEMAS",
    "DEFAULT_TONE",
    "GARMENT_CATEGORIES",
    "GARMENT_KEYWORDS",
    "NEUTRAL_CATEGORY",
    "FashionTemplateRenderer",
    "ProductFacts",
    "RenderedPack",
    "SEO_META_DESCRIPTION_MAX",
    "SEO_META_DESCRIPTION_MIN",
    "SEO_META_TITLE_MAX",
    "TONES",
    "TemplateRenderError",
    "infer_garment_category",
    "render_channel",
    "render_pack",
    "seo_meta_title",
]
