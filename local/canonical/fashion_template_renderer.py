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

TONES: Tuple[str, ...] = ("luxury", "casual", "trendy")
DEFAULT_TONE = "luxury"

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
}
TELEGRAM_LEADS: Dict[str, Tuple[str, ...]] = {
    "luxury": (
        "برای {season}؛ با پارچهٔ {fabric_type}.",
        "برای {season}؛ جنس {fabric_type}.",
        "برای {season}؛ با پارچهٔ {fabric_type} و یک ست ساده.",
    ),
    "casual": (
        "برای روزهای {season}؛ بپوش و ست کن.",
        "برای {season}؛ یک ست ساده ببند.",
        "برای {season}؛ با پارچهٔ {fabric_type} و ست روزمره.",
    ),
    "trendy": (
        "استایل {season_style} را با همین ست کامل کن.",
        "برای {season}؛ با پارچهٔ {fabric_type} به‌روز بمان.",
        "ست {season_style} را با همین کامل کن.",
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
}

SEO_WEB_LEADS: Dict[str, str] = {
    "luxury": "این {title} با پارچهٔ {fabric_type} برای {season} "
              "انتخاب شده است.",
    "casual": "این {title} برای {season} است؛ با پارچهٔ {fabric_type} "
              "و یک ست ساده.",
    "trendy": "برای {season}، {title} با پارچهٔ {fabric_type} را بردار "
              "و متفاوت ست کن.",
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
SEO_INTENT_KEYWORDS: Tuple[str, ...] = (
    "خرید پوشاک",
    "راهنمای سایز",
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
         ("title", "fabric_type", "season", "color", "fit", "tone")},
        ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    seed = f"b7|{channel}|{slot}|{material}".encode("utf-8")
    return int.from_bytes(hashlib.sha256(seed).digest()[:8], "big") % size


def _pick(bank: Tuple[str, ...], values: Dict[str, str], channel: str,
          slot: str) -> str:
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


def seo_meta_title(facts: ProductFacts) -> str:
    """High-CTR meta title, always ≤60 characters (roadmap §4.1)."""
    values = facts.validated().template_values()
    full = SEO_TITLE_TEMPLATE.format(**values)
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
    head = (f"«{values['title']}» با پارچهٔ {values['fabric_type']}"
            f"{colour} برای {values['season']}؛ ")
    candidates = [
        head + opener.format(**values) + closer
        for opener in SEO_META_OPENERS[values["tone"]]
        for closer in SEO_META_CLOSERS
    ]
    # Only a title too long for every full frame is shortened, on a word
    # boundary; the sentence itself stays complete.
    candidates.append(
        f"«{_clip_words(values['title'], 40)}» با پارچهٔ "
        f"{values['fabric_type']}{colour} برای {values['season']}؛ "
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
            f"«{short_title}» با پارچهٔ {values['fabric_type']}"
            f"{colour} برای {values['season']}؛ مشخصات کامل و جزئیات "
            "این محصول را در صفحهٔ محصول ببینید.",
            f"«{short_title}» با پارچهٔ {values['fabric_type']}؛ "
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
    lead = SEO_WEB_LEADS[values["tone"]].format(**values)
    web_copy = (
        f"{SEO_TITLE_TEMPLATE.format(**values)}\n\n"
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
        _pick(INSTAGRAM_HOOKS[tone], values,
              "instagram_caption", "hook").format(**values),
        _pick(INSTAGRAM_BODIES[tone], values,
              "instagram_caption", "body").format(**values),
        "✨ مشخصات:\n" + "\n".join(_spec_bullets(values)),
        _pick(INSTAGRAM_CTAS[tone], values,
              "instagram_caption", "cta").format(**values),
    ]
    return {
        "caption_fa": "\n\n".join(blocks),
        "hashtags": _instagram_hashtags(values),
        "alt_text": (f"{values['title']} با پارچهٔ {values['fabric_type']}، "
                     f"مناسب {values['season']}."),
    }


def _render_telegram(values: Dict[str, str]) -> Dict:
    tone = values["tone"]
    announcement = "\n\n".join([
        f"«{values['title']}»",
        _pick(TELEGRAM_LEADS[tone], values,
              "telegram_announcement", "lead").format(**values),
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
        divergences = check_hashtag_vocabulary(
            tags, channel=channel, noun=noun,
            # Title and notes are not vocabulary exceptions. The approved
            # color registry (or exact approved term) must vouch for color.
            allow=[values["fabric_type"], values["season"]],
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
    "CHANNEL_ORDER",
    "CHANNEL_SCHEMAS",
    "DEFAULT_TONE",
    "FashionTemplateRenderer",
    "ProductFacts",
    "RenderedPack",
    "SEO_META_DESCRIPTION_MAX",
    "SEO_META_DESCRIPTION_MIN",
    "SEO_META_TITLE_MAX",
    "TONES",
    "TemplateRenderError",
    "render_channel",
    "render_pack",
    "seo_meta_title",
]
