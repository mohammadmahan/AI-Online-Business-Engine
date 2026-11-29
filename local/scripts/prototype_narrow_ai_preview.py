#!/usr/bin/env python3
"""Bounded, local prototype: llama3.2 writes only the Persian body.

This is NOT integrated into the bridge or canonical engine. It keeps the
existing output contracts and shared vocabulary guard, but removes the model's
responsibility for keywords, hashtags, SEO metadata and required rationale:

  - structured facts: title, fabric_type, season (+ the selected tone label)
  - keywords/hashtags: exact fabric_type + season only (no title/notes/category)
  - body: the only model-authored text, via Ollama schema-constrained JSON

Run with the existing local llama3.2 model. The prototype writes nothing to the
database and changes no canonical file.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "local"))

from canonical.ai_contracts import validate_ai_output  # noqa: E402
from canonical.ai_providers_multi import redact_ai  # noqa: E402
from canonical.ai_runtime import AiProviderError  # noqa: E402
from canonical.ai_tasks import check_hashtag_vocabulary  # noqa: E402
from canonical.fashion_copy import (  # noqa: E402
    TONE_PRESETS,
    FashionBrief,
    check_invented_facts,
    telegram_render,
)
from canonical.telegram_contracts import MAX_TEXT_CHARS  # noqa: E402
from services.ollama_transport import make_ollama_transport  # noqa: E402

BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2")
transport = make_ollama_transport(BASE_URL, MODEL, timeout_s=120.0)

BODY_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["body_fa"],
    "properties": {
        "body_fa": {"type": "string", "minLength": 20, "maxLength": 500},
    },
}
SYSTEM = (
    "You write one short Persian product-copy body. Return only JSON with "
    "the single field body_fa. Use only the supplied facts. Do not add "
    "prices, links, discounts, categories, colors, sizes, materials, or "
    "claims that are not in the facts. Do not use English or any other "
    "language. No hashtags, no keywords, no headings, no JSON outside the "
    "one field. Write one or two short sentences."
)

CASES = [
    ("seo_copy", "پیراهن ابریشمی گل‌دار", "ابریشم", "بهار",
     "برش آزاد، مناسب مهمانی روزانه، رنگ شرابی", "luxury"),
    ("instagram_caption", "کتان تابستانی راه‌راه", "کتان", "تابستان",
     "خنک و سبک، مناسب سفر و پیاده‌روی شهری", "casual"),
    ("telegram_announcement", "مانتو کرپ اداری", "کرپ", "پاییز",
     "دوخت تمیز، مناسب محیط کار، رنگ سرمه‌ای", "trendy"),
]

CHANNEL_BODY = {
    "seo_copy": "یک متن کوتاه و روان برای صفحه محصول",
    "instagram_caption": "یک کپشن کوتاه اینستاگرام بدون هشتگ",
    "telegram_announcement": "یک اطلاعیه کوتاه کانال تلگرام بدون هشتگ",
}


def body_prompt(channel: str, title: str, fabric: str, season: str,
                tone: str) -> str:
    preset = TONE_PRESETS[tone]
    return (
        f"نوع متن: {CHANNEL_BODY[channel]}\n"
        f"عنوان محصول: {title}\n"
        f"جنس پارچه: {fabric}\n"
        f"فصل: {season}\n"
        f"لحن: {preset.label_fa}\n"
        "فقط همین چهار واقعیت را به کار ببر. یادداشت فروشنده، دسته، رنگ، "
        "سایز، قیمت، لینک و هیچ ادعای دیگری را اضافه نکن."
    )


def generate_body(channel: str, title: str, fabric: str, season: str,
                  tone: str) -> str:
    request_dict = {
        "url": f"{BASE_URL}/api/chat",
        "model": MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": body_prompt(channel, title, fabric,
                                                    season, tone)},
        ],
        "stream": False,
        "format": BODY_SCHEMA,
        "options": {"num_predict": 256, "temperature": 0.7},
    }
    response = transport(request_dict)
    message = response.get("message") or {}
    content = message.get("content")
    if not isinstance(content, str):
        raise ValueError("model returned no message.content")
    parsed = json.loads(content)
    if not isinstance(parsed, dict) or set(parsed) != {"body_fa"}:
        raise ValueError("model did not return exactly body_fa")
    body = parsed.get("body_fa")
    if not isinstance(body, str) or not 20 <= len(body.strip()) <= 500:
        raise ValueError("model body is outside the body schema")
    return body.strip()


def assemble(channel: str, body: str, title: str, fabric: str,
             season: str):
    hashtags = [f"#{fabric}", f"#{season}"]
    if channel == "seo_copy":
        meta = (f"{title} با جنس {fabric}، مناسب برای {season}؛ "
                "متن صفحه محصول با تمرکز بر همین مشخصات.")
        web = body if len(body) >= 40 else f"{body} {meta}"
        return {
            "meta_description_fa": meta,
            "web_copy_fa": web,
            "seo_keywords": [fabric, season],
            "rationale": ("بدنه فقط از عنوان، جنس پارچه و فصل ساخته شده است؛ "
                          "سایر فیلدها با قواعد ثابت پر شده‌اند."),
        }
    if channel == "instagram_caption":
        return {
            "caption_fa": body,
            "hashtags": hashtags,
            "alt_text": f"{title} با جنس {fabric} در فصل {season}",
        }
    return {
        "announcement_fa": body,
        "hashtags": hashtags,
    }


def check(channel: str, payload: dict, brief: FashionBrief) -> list[str]:
    schema_id = {
        "seo_copy": "seo_copy.v1",
        "instagram_caption": "caption_proposal.v1",
        "telegram_announcement": "telegram_announcement.v1",
    }[channel]
    result = validate_ai_output(schema_id, payload)
    problems = [f"schema: {e}" for e in result.get("errors", [])]
    if channel == "seo_copy":
        problems += check_hashtag_vocabulary(
            payload.get("seo_keywords") or [], channel=channel,
            noun="keyword", allow=[brief.fabric_type, brief.season])
    else:
        problems += check_hashtag_vocabulary(
            payload.get("hashtags") or [], channel=channel,
            allow=[brief.fabric_type, brief.season])
    entity = brief.entity()
    problems += check_invented_facts(payload, entity, channel)
    if channel == "telegram_announcement":
        rendered = telegram_render(
            payload.get("announcement_fa", ""),
            payload.get("hashtags") or [],
            payload.get("cta_fa", ""),
        )
        if len(rendered) > MAX_TEXT_CHARS:
            problems.append("telegram: rendered text exceeds channel cap")
    return problems


def main() -> int:
    results = []
    for channel, title, fabric, season, notes, tone in CASES:
        brief = FashionBrief(
            title=title, fabric_type=fabric, season=season,
            notes=notes, tone=tone,
        ).validated()
        for run in range(1, 6):
            started = time.time()
            try:
                body = generate_body(channel, title, fabric, season, tone)
                payload = assemble(channel, body, title, fabric, season)
                problems = check(channel, payload, brief)
                ok = not problems
                code = None if ok else "PROTOTYPE_REFUSED"
            except (AiProviderError, ValueError, json.JSONDecodeError) as exc:
                body = None
                payload = None
                problems = [redact_ai(str(exc))[:240]]
                ok = False
                code = "PROTOTYPE_REFUSED"
            elapsed_ms = round((time.time() - started) * 1000)
            row = {
                "channel": channel,
                "run": run,
                "ok": ok,
                "code": code,
                "elapsed_ms": elapsed_ms,
                "body": body,
                "payload": payload,
                "problems": problems,
                # Contract/guard acceptance is not content usefulness:
                # a human must review every accepted body separately.
                "usable": None,
            }
            results.append(row)
            print(json.dumps(row, ensure_ascii=False))
    summary = {}
    for channel, *_ in CASES:
        rows = [r for r in results if r["channel"] == channel]
        summary[channel] = {
            "submissions": len(rows),
            "accepted": sum(1 for r in rows if r["ok"]),
            "refused": sum(1 for r in rows if not r["ok"]),
            "usable": None,
            "usable_note": ("manual content review required; contract/guard "
                            "acceptance is not usefulness"),
            "latencies_ms": [r["elapsed_ms"] for r in rows],
        }
    out = {
        "model": MODEL,
        "mode": "prototype_body_only",
        "summary": summary,
        "results": results,
    }
    out_path = ROOT / ".git" / "aobe-local-secrets" / "prototype-results.json"
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2),
                        encoding="utf-8")
    print(json.dumps({"summary": summary}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
