#!/usr/bin/env python3
"""B7 copy-quality benchmark — Arm A (renderer) and model Arms B/C.

Host-only, additive measurement. It drives the SAME renderer, engine,
contracts and guards the B7 preview uses; it changes none of them.

  - Arm A (`--arm renderer`): `fashion_template_renderer` payloads handed to
            `FashionCopywritingEngine` on `MockAiProvider` exactly as
            `local/scripts/fashion_copy_preview.py` does, so every shipped
            contract/vocabulary/invented-fact/hygiene/Telegram-cap guard
            still runs on each draft.
  - Arm B (`--arm dorna1`): `partai/dorna-llama3:8b-instruct-q4_0` (Dorna 1)
            through `FashionCopywritingEngine` + the canonical Ollama adapter
            and the loopback transport, with the SAME fixtures, prompts,
            JSON Schema, guards and checks as Arm A.
  - Arm C (`--arm qwen`): `qwen2.5:7b`, identical path and parameters.

Model arms use one local Ollama daemon on 127.0.0.1 only. No paid provider,
credential, database, Docker relay or customer/order data is involved.

Safety defaults:

  - dry-run is the default: it prints the run plan (fixtures, hashes,
    counted strata, target path) and writes NOTHING. A model-arm dry-run
    does not contact the daemon.
  - `--run` executes the selected arm and writes one manifest JSON under
    `/tmp`; an output path inside the repository is refused.
  - nothing is persisted into a product, a database or the repository.

Decoding (model arms) is fixed and recorded per run: temperature 0.2,
seed 42, num_ctx 8192, num_predict 1024, `format` = the channel contract's
JSON Schema (engine behaviour, unchanged), at most one retry per channel
on any failure (both attempts are recorded; nothing is silently repaired).

Latency reporting is deliberately split. `per_channel_*` is one channel's
own cost. `bridge_workload_total` is the whole per-brief workload (three
channels + engine + contracts). The B7 bridge spawns ONE CLI process per
brief for all three channels against `COPY_PREVIEW_TIMEOUT_MS = 20_000`;
per-channel timing is therefore not a bridge-viability measurement, and
this harness reports `bridge_viability: "not-assessed"` for every arm.

Usage:

    python3 local/scripts/benchmark_copy_quality.py                     # dry-run plan
    python3 local/scripts/benchmark_copy_quality.py --run                # Arm A → /tmp
    python3 local/scripts/benchmark_copy_quality.py --arm dorna1 --run   # Arm B → /tmp
    python3 local/scripts/benchmark_copy_quality.py --arm qwen --run     # Arm C → /tmp
    python3 local/scripts/benchmark_copy_quality.py --run --repeats 5 --out /tmp/x.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import platform
import subprocess
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCAL = ROOT / "local"
if str(LOCAL) not in sys.path:
    sys.path.insert(0, str(LOCAL))

from canonical import fashion_copy as fc  # noqa: E402
from canonical.ai_contracts import (OutputValidationError,  # noqa: E402
                                    validate_ai_output)
from canonical.ai_runtime import (  # noqa: E402
    DEFAULT_ROUTING_POLICY, MOCK_ROUTING_POLICY, MockAiProvider, ModelRouter)
from canonical.ai_tasks import (  # noqa: E402
    _APPROVED_COLORS_FA, check_hashtag_vocabulary)
from canonical.fashion_template_renderer import (  # noqa: E402
    CHANNEL_ORDER, CHANNEL_SCHEMAS, SEO_META_DESCRIPTION_MAX,
    SEO_META_DESCRIPTION_MIN, SEO_META_TITLE_MAX, FashionTemplateRenderer,
    ProductFacts, RenderedPack, seo_meta_title)
from canonical.telegram_contracts import MAX_TEXT_CHARS  # noqa: E402

TOOL = "benchmark_copy_quality"
VERSION = 2

DEFAULT_FIXTURES = LOCAL / "fixtures" / "copy_benchmark_v1.json"
_TMP_ROOT = Path("/tmp") if Path("/tmp").is_dir() else Path("/tmp")
DEFAULT_OUT_DIR = _TMP_ROOT / "b7-copy-benchmark"

# Mirror of `commerce/src/server/ai/copy-preview.ts` COPY_PREVIEW_TIMEOUT_MS.
# Recorded here, not imported: the TS bridge is not a Python dependency and
# this harness must never look like it exercises that bridge.
BRIDGE_TIMEOUT_MS = 20_000

ARMS = ("renderer", "dorna1", "qwen")
MODEL_ARMS = {
    "dorna1": {"label": "B",
               "model": "partai/dorna-llama3:8b-instruct-q4_0"},
    "qwen": {"label": "C", "model": "qwen2.5:7b"},
}
OLLAMA_BASE_URL = "http://127.0.0.1:11434"
MODEL_TEMPERATURE = 0.2
MODEL_SEED = 42
MODEL_NUM_CTX = 8192
MODEL_MAX_TOKENS = 1024
MODEL_TIMEOUT_S = 120.0
# Primary attempt + at most one retry (design G1: contract validity after
# <= 1 retry). Every attempt is recorded; nothing is repaired.
MODEL_MAX_ATTEMPTS = 2

APPROVED_FABRICS = ("کرپ", "پلی‌استر", "ابریشم", "کتان", "جین", "پشمی")
STRATA = ("complete", "typical", "sparse", "adversarial")
BRIEF_FIELDS = ("title", "fabric_type", "season", "notes", "tone")
PLACEHOLDERS = ("{}", "[]", "TBD", "None", "#هشتگ", "IMAGE")

BENCHMARK_NOTES = (
    "per_channel_* is one channel's own cost; it is not the B7 bridge's "
    "budget.",
    "bridge_workload_total covers all three channels plus the engine and "
    "contracts for one brief, excluding Node process startup; the bridge "
    "allows 20000 ms for that whole request.",
    "bridge_viability is reported as 'not-assessed': per-channel timing "
    "alone never establishes that a model (or any arm) fits the bridge.",
    "Arm A ignores seller notes by design (colour/fit are not rendered), so "
    "notes coverage is not an accuracy comparison.",
    "Model arms use only the local Ollama daemon at 127.0.0.1:11434; no "
    "paid/cloud provider, credential, database or Docker relay is used.",
    "Model retries are repeat requests, never repairs: the first valid "
    "answer is scored and every failed attempt stays in the manifest.",
    "SEO meta descriptions are contract-checked at 50–160 chars; the "
    "renderer's own 140–160 target is reported separately as a quality "
    "statistic, not as a contract failure.",
)


# --- fixtures ---------------------------------------------------------------

def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_fixture(path: Path) -> dict:
    doc = json.loads(path.read_text(encoding="utf-8"))
    briefs = doc.get("briefs")
    if not isinstance(briefs, list) or not briefs:
        raise ValueError(f"{path}: expected a non-empty 'briefs' array")
    seen = set()
    for index, entry in enumerate(briefs):
        if not isinstance(entry, dict):
            raise ValueError(f"{path}: brief[{index}] is not an object")
        missing = [key for key in ("id", "stratum", *BRIEF_FIELDS)
                   if key not in entry]
        if missing:
            raise ValueError(f"{path}: brief[{index}] is missing {missing}")
        if entry["id"] in seen:
            raise ValueError(f"{path}: duplicate brief id {entry['id']!r}")
        seen.add(entry["id"])
    return doc


def brief_from_entry(entry: dict) -> fc.FashionBrief:
    """The B7-expressible brief — id/stratum stay benchmark metadata."""
    return fc.FashionBrief(**{key: entry[key] for key in BRIEF_FIELDS})


def facts_from_brief(brief: fc.FashionBrief) -> ProductFacts:
    """No colour/fit: the bridge's payload cannot carry them either."""
    return ProductFacts(title=brief.title, fabric_type=brief.fabric_type,
                        season=brief.season, tone=brief.tone)


# --- engine (identical shape to the preview CLI) -----------------------------

def _engine_from_pack(pack: RenderedPack) -> fc.FashionCopywritingEngine:
    responses = {
        CHANNEL_SCHEMAS[name]: json.dumps(payload, ensure_ascii=False)
        for name, payload in pack.channels.items()
    }
    return fc.FashionCopywritingEngine(
        ModelRouter({"mock": MockAiProvider(responses=responses)},
                    policy=MOCK_ROUTING_POLICY))


# --- shipped guards, reused verbatim -----------------------------------------

def _strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from _strings(item)
    elif isinstance(value, (list, tuple)):
        for item in value:
            yield from _strings(item)


def _text(payload) -> str:
    return "\n".join(_strings(payload))


def claim_ledger(text: str, source: str) -> list:
    """Benchmark-only ledger: an asserted fact with no basis in the brief."""
    written = fc._normalise_fa(text)
    claims = []

    def add(claim: str, kind: str) -> None:
        claim = claim.strip()
        if claim and not any(c["claim"] == claim and c["kind"] == kind
                             for c in claims):
            claims.append({"claim": claim, "kind": kind,
                           "supported": claim in source,
                           "basis": "brief-title/fabric/season/notes"})

    for match in fc._INVENTED_FACT_RE.finditer(written):
        add(match.group(0), "price/link/discount")
    for colour in sorted(_APPROVED_COLORS_FA):
        if len(colour) >= 2 and colour in written:
            add(colour, "colour")
    for match in fc._COLOUR_PHRASE_RE.finditer(written):
        add(fc._normalise_fa(match.group(1)), "colour")
    for match in fc._SIZE_NUMBER_RE.finditer(written):
        add(f"سایز {match.group(1)}", "size")
    return claims


def placeholder_hits(payload) -> list:
    text = _text(payload)
    hits = [f"literal {token!r}" for token in PLACEHOLDERS if token in text]
    for path, value in fc._iter_strings(payload):
        if not str(value).strip():
            hits.append(f"empty {path}")
    return hits


LENGTH_FLAG_KEYS = ("_within_cap", "_within_contract", "_within_bounds",
                    "_within_bound")


def length_failures(lengths: dict) -> list:
    return [key for key, value in lengths.items()
            if key.endswith(LENGTH_FLAG_KEYS) and not value]


def channel_checks(name: str, payload: dict,
                   brief: fc.FashionBrief, facts: ProductFacts) -> dict:
    entity = brief.entity()
    schema = validate_ai_output(CHANNEL_SCHEMAS[name], payload)
    if name == "seo_copy":
        tags, noun = payload.get("seo_keywords") or [], "keyword"
    else:
        tags, noun = payload.get("hashtags") or [], "hashtag"
    vocabulary = check_hashtag_vocabulary(
        tags, channel=name, noun=noun,
        allow=[brief.fabric_type, brief.season])
    invented = fc.check_invented_facts(payload, entity, name)

    hygiene = []
    if name == "instagram_caption":
        hygiene += fc.check_caption_hygiene(payload, entity, name)
    elif name == "telegram_announcement":
        hygiene += fc.caption_text_problems(
            payload.get("announcement_fa", ""), "announcement_fa", name)
        hygiene += fc.caption_text_problems(
            payload.get("cta_fa", ""), "cta_fa", name)
    else:
        hygiene += fc.caption_text_problems(
            payload.get("meta_description_fa", ""), "meta_description_fa",
            name, require_cta=False)
        hygiene += fc.caption_text_problems(
            payload.get("web_copy_fa", ""), "web_copy_fa", name,
            require_cta=False)

    lengths = {}
    if name == "telegram_announcement":
        rendered = fc.telegram_render(
            payload.get("announcement_fa", ""),
            payload.get("hashtags") or [],
            payload.get("cta_fa", ""))
        lengths = {"rendered_chars": len(rendered),
                   "channel_cap": MAX_TEXT_CHARS,
                   "within_cap": len(rendered) <= MAX_TEXT_CHARS}
    elif name == "instagram_caption":
        lengths = {"caption_chars": len(payload.get("caption_fa", ""))}
    else:
        meta = payload.get("meta_description_fa", "")
        title = seo_meta_title(facts)
        keywords = payload.get("seo_keywords") or []
        # The CONTRACT is 50–160. The renderer's own SERP TARGET is 140–160;
        # falling short of the target is a quality datapoint, not a
        # contract failure, so the two are reported separately.
        lengths = {
            "meta_description_chars": len(meta),
            "meta_contract_bounds": [50, SEO_META_DESCRIPTION_MAX],
            "meta_within_contract": 50 <= len(meta)
            <= SEO_META_DESCRIPTION_MAX,
            "meta_target_bounds": [SEO_META_DESCRIPTION_MIN,
                                   SEO_META_DESCRIPTION_MAX],
            "meta_meets_target": SEO_META_DESCRIPTION_MIN <= len(meta)
            <= SEO_META_DESCRIPTION_MAX,
            "meta_title_chars": len(title),
            "meta_title_max": SEO_META_TITLE_MAX,
            "meta_title_within_bound": len(title) <= SEO_META_TITLE_MAX,
            "keywords": len(keywords),
            "keywords_within_bounds": 1 <= len(keywords) <= 15,
        }

    source = fc._normalise_fa(json.dumps(brief.context(),
                                         ensure_ascii=False))
    ledger = claim_ledger(_text(payload), source)
    return {
        "task_type": fc.CHANNELS[name]["task_type"],
        "schema_id": CHANNEL_SCHEMAS[name],
        "schema_valid": bool(schema.get("valid")),
        "schema_errors": list(schema.get("errors") or []),
        "vocabulary": vocabulary,
        "invented_facts": invented,
        "hygiene": hygiene,
        "lengths": lengths,
        "length_failures": length_failures(lengths),
        "claim_ledger": {
            "asserted": ledger,
            "unsupported": [c for c in ledger if not c["supported"]],
        },
        "placeholder_hits": placeholder_hits(payload),
        "payload": payload,
    }


def channel_ok(channel: dict) -> bool:
    return bool(
        channel["schema_valid"] and not channel["vocabulary"]
        and not channel["invented_facts"] and not channel["hygiene"]
        and not channel["claim_ledger"]["unsupported"]
        and not channel["placeholder_hits"]
        and not channel["length_failures"])


# --- latency ----------------------------------------------------------------

def percentile(samples: list, p: float):
    orderable = [s for s in samples if isinstance(s, (int, float))]
    if not orderable:
        return None
    ordered = sorted(orderable)
    index = min(len(ordered) - 1,
                max(0, math.ceil(p / 100.0 * len(ordered)) - 1))
    return round(ordered[index], 3)


def latency_summary(samples: list) -> dict:
    orderable = [s for s in samples if isinstance(s, (int, float))]
    return {"samples": [round(value, 3) for value in orderable],
            "count": len(orderable),
            "p50": percentile(orderable, 50),
            "p95": percentile(orderable, 95),
            "max": round(max(orderable), 3) if orderable else None}


# --- Arm A run --------------------------------------------------------------

def run_brief(entry: dict, repeats: int) -> dict:
    brief = brief_from_entry(entry)
    facts = facts_from_brief(brief)
    renderer = FashionTemplateRenderer()
    render_ms = {name: [] for name in CHANNEL_ORDER}
    workload_ms = []
    payloads = None

    for _ in range(repeats):
        started = time.perf_counter()
        channels = {}
        for name in CHANNEL_ORDER:
            channel_started = time.perf_counter()
            channels[name] = renderer.render(name, facts)
            render_ms[name].append(
                (time.perf_counter() - channel_started) * 1000)
        pack = RenderedPack(facts=facts, channels=channels)
        copy_pack = _engine_from_pack(pack).generate_pack(brief,
                                                          mode="dry-run")
        workload_ms.append((time.perf_counter() - started) * 1000)
        if not copy_pack.ok:
            failures = [f"{name}: {rep.error or rep.divergences}"
                        for name, rep in copy_pack.reports.items()
                        if not rep.ok]
            raise RuntimeError(f"{entry['id']}: generation failed — "
                               + "; ".join(failures))
        current = {name: copy_pack.reports[name].proposal.payload
                   for name in CHANNEL_ORDER}
        if payloads is None:
            payloads = current
        elif current != payloads:
            raise RuntimeError(f"{entry['id']}: rerun produced different "
                               "payloads — Arm A is not reproducible")

    channels = {name: channel_checks(name, payloads[name], brief, facts)
                for name in CHANNEL_ORDER}
    ok = all(channel_ok(channel) for channel in channels.values())
    return {
        "id": entry["id"],
        "stratum": entry["stratum"],
        "tone": brief.tone,
        "facts": {"title": brief.title, "fabric_type": brief.fabric_type,
                  "season": brief.season},
        "notes_present": bool(brief.notes),
        "notes_rendered": False,
        "ok": ok,
        "latency_ms": {
            "per_channel_render": {name: latency_summary(render_ms[name])
                                   for name in CHANNEL_ORDER},
            "bridge_workload_total": latency_summary(workload_ms),
        },
        "channels": channels,
    }


# --- model arms (B / C) -----------------------------------------------------

def model_policy():
    """The shipped routing policy at the benchmark's fixed decoding."""
    from dataclasses import replace
    return {task: replace(target, temperature=MODEL_TEMPERATURE,
                          max_tokens=MODEL_MAX_TOKENS)
            for task, target in DEFAULT_ROUTING_POLICY.items()}


def make_benchmark_transport(model: str, recorder: list,
                             base_url: str = OLLAMA_BASE_URL,
                             timeout_s: float = MODEL_TIMEOUT_S):
    """Loopback transport that records Ollama's own timings and pins the
    benchmark's seed / context window without touching the canonical
    adapter or its production options."""
    from services.ollama_transport import make_ollama_transport

    base = make_ollama_transport(base_url, model, timeout_s)

    def transport(request_dict):
        payload = dict(request_dict)
        options = dict(payload.get("options") or {})
        options.update({"seed": MODEL_SEED, "num_ctx": MODEL_NUM_CTX,
                        "num_predict": int(options.get("num_predict",
                                                       MODEL_MAX_TOKENS))})
        payload["options"] = options
        started = time.perf_counter()
        try:
            body = base(payload)
        except Exception as exc:  # recorded, then re-raised unchanged
            recorder.append({
                "ok": False,
                "wall_ms": round((time.perf_counter() - started) * 1000, 3),
                "error": f"{type(exc).__name__}: {exc}",
            })
            raise
        recorder.append({
            "ok": True,
            "wall_ms": round((time.perf_counter() - started) * 1000, 3),
            "model": body.get("model"),
            "done_reason": body.get("done_reason"),
            "total_duration_ms": round(
                int(body.get("total_duration", 0)) / 1e6, 3),
            "load_duration_ms": round(
                int(body.get("load_duration", 0)) / 1e6, 3),
            "prompt_eval_count": body.get("prompt_eval_count"),
            "prompt_eval_duration_ms": round(
                int(body.get("prompt_eval_duration", 0)) / 1e6, 3),
            "eval_count": body.get("eval_count"),
            "eval_duration_ms": round(
                int(body.get("eval_duration", 0)) / 1e6, 3),
        })
        return body

    return transport


def build_model_engine(model: str, *, transport=None, recorder=None):
    """Engine on the canonical Ollama adapter over a loopback transport."""
    from services.ai_runtime_factory import build_default_ai_router

    recorder = recorder if recorder is not None else []
    transport = transport or make_benchmark_transport(model, recorder)
    router = build_default_ai_router(
        model=model, transport=transport, timeout_s=MODEL_TIMEOUT_S,
        policy=model_policy())
    return fc.FashionCopywritingEngine(router), recorder


def _failed_channel(name: str, error: str, attempts: list) -> dict:
    return {
        "task_type": fc.CHANNELS[name]["task_type"],
        "schema_id": CHANNEL_SCHEMAS[name],
        "schema_valid": False,
        "schema_errors": [error],
        "vocabulary": [],
        "invented_facts": [],
        "hygiene": [],
        "lengths": {},
        "length_failures": [],
        "claim_ledger": {"asserted": [], "unsupported": []},
        "placeholder_hits": [],
        "payload": None,
        "error": error,
        "attempts": attempts,
    }


def run_model_brief(entry: dict, engine) -> dict:
    """One brief through the model engine: <= 2 attempts per channel."""
    brief = brief_from_entry(entry)
    facts = facts_from_brief(brief)
    channels = {}
    per_channel_ms = {name: [] for name in CHANNEL_ORDER}
    first_pass_ms = []
    all_attempts_ms = []
    retries = 0
    usage = {"prompt_tokens": 0, "completion_tokens": 0}
    brief_started = time.perf_counter()

    for name in CHANNEL_ORDER:
        attempts = []
        payload = None
        final_error = None
        for attempt in range(1, MODEL_MAX_ATTEMPTS + 1):
            started = time.perf_counter()
            report = None
            error = None
            try:
                report = engine.generate(name, brief, mode="dry-run")
            except OutputValidationError as exc:
                error = f"OutputValidationError: {exc}"
            except Exception as exc:  # provider/transport failure
                error = f"{type(exc).__name__}: {exc}"
            elapsed = (time.perf_counter() - started) * 1000
            per_channel_ms[name].append(elapsed)
            all_attempts_ms.append(elapsed)
            if attempt == 1:
                first_pass_ms.append(elapsed)
            ok = bool(report is not None and report.ok
                      and getattr(report, "proposal", None) is not None)
            if report is not None and report.proposal is not None:
                for key in usage:
                    usage[key] += int(
                        (report.proposal.usage or {}).get(key, 0))
            if not ok and error is None:
                error = (str(getattr(report, "error", "") or
                             "generation failed")
                         if report is not None else "generation failed")
            attempts.append({
                "attempt": attempt,
                "ok": ok,
                "elapsed_ms": round(elapsed, 3),
                "failure_class": None if ok else getattr(
                    report, "failure_class", None) or "B",
                "error": None if ok else error,
            })
            if ok:
                payload = report.proposal.payload
                final_error = None
                break
            final_error = error
            if attempt < MODEL_MAX_ATTEMPTS:
                retries += 1

        if payload is None:
            channels[name] = _failed_channel(name, final_error or "failed",
                                             attempts)
        else:
            record = channel_checks(name, payload, brief, facts)
            record["attempts"] = attempts
            channels[name] = record

    elapsed_ms = (time.perf_counter() - brief_started) * 1000
    ok = all(channel_ok(channel) for channel in channels.values())
    return {
        "id": entry["id"],
        "stratum": entry["stratum"],
        "tone": brief.tone,
        "facts": {"title": brief.title, "fabric_type": brief.fabric_type,
                  "season": brief.season},
        "notes_present": bool(brief.notes),
        "ok": ok,
        "retries": retries,
        "usage": usage,
        "latency_ms": {
            "per_channel": {name: latency_summary(per_channel_ms[name])
                            for name in CHANNEL_ORDER},
            "bridge_workload_total": latency_summary([elapsed_ms]),
            "bridge_workload_first_pass": round(sum(first_pass_ms), 3),
            "all_attempts_total": round(sum(all_attempts_ms), 3),
        },
        "channels": channels,
    }


# --- environment / model provenance -----------------------------------------

def _http_json(url: str, payload=None):
    """Loopback Ollama metadata call (imported lazily; Arm A never uses it)."""
    import urllib.request

    if not url.startswith(OLLAMA_BASE_URL):
        raise ValueError(f"refusing non-loopback metadata URL {url!r}")
    data = (json.dumps(payload, ensure_ascii=False).encode("utf-8")
            if payload is not None else None)
    request = urllib.request.Request(
        url, data=data, method="POST" if data is not None else "GET",
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def collect_model_metadata(model: str, *, base_url: str = OLLAMA_BASE_URL,
                           fetch=None) -> dict:
    """Resolved tag, digest, size, quantization, context and licence."""
    fetch = fetch or _http_json
    version = fetch(f"{base_url}/api/version")
    tags = fetch(f"{base_url}/api/tags")
    entry = next((item for item in tags.get("models", [])
                  if item.get("name") == model), None)
    if entry is None:
        raise ValueError(f"model {model!r} is not present in the local "
                         "Ollama inventory")
    show = fetch(f"{base_url}/api/show", {"model": model})
    details = dict(entry.get("details") or {})
    license_text = show.get("license") or ""
    return {
        "name": entry.get("name"),
        "digest": entry.get("digest"),
        "size_bytes": entry.get("size"),
        "size_gib": round(int(entry.get("size") or 0) / 1024 ** 3, 2),
        "modified_at": entry.get("modified_at"),
        "format": details.get("format"),
        "family": details.get("family"),
        "parameter_size": details.get("parameter_size"),
        "quantization": details.get("quantization_level"),
        "context_length": details.get("context_length"),
        "embedding_length": details.get("embedding_length"),
        "capabilities": list(entry.get("capabilities") or []),
        "license_present_in_manifest": bool(license_text.strip()),
        "license_first_line": (license_text.strip().splitlines()[0]
                               if license_text.strip() else None),
        "license_chars": len(license_text),
        "system_prompt": show.get("system"),
        "ollama_version": version.get("version"),
        "inventory_source": f"{base_url}/api/tags",
    }


def environment_snapshot(*, include_models: bool = False) -> dict:
    snapshot = {
        "python": platform.python_version(),
        "platform": platform.platform(),
        "machine": platform.machine(),
        "git_head": _git("rev-parse", "HEAD"),
        "git_dirty": bool(_git("status", "--porcelain")),
        "git_status_short": (_git("status", "--short") or "").splitlines(),
        "repo_root": str(ROOT),
    }
    if include_models:
        snapshot["disk"] = _disk()
    return snapshot


def _disk() -> dict:
    try:
        result = subprocess.run(["df", "-k", "/System/Volumes/Data"],
                                capture_output=True, text=True, timeout=10)
        line = result.stdout.strip().splitlines()[-1].split()
        return {"filesystem": line[0], "size_kib": int(line[1]),
                "used_kib": int(line[2]),
                "available_kib": int(line[3]),
                "available_gib": round(int(line[3]) / 1024 ** 2, 2),
                "capacity": line[4]}
    except (OSError, IndexError, ValueError, subprocess.SubprocessError):
        return {}


def _git(*args: str):
    try:
        result = subprocess.run(["git", "-C", str(ROOT), *args],
                                capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.SubprocessError):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip()


# --- manifests --------------------------------------------------------------

def _fixture_block(fixture_doc: dict, fixture_path: Path) -> dict:
    strata = Counter(entry["stratum"] for entry in fixture_doc["briefs"])
    tones = Counter(entry["tone"] for entry in fixture_doc["briefs"])
    return {
        "path": str(fixture_path),
        "sha256": sha256_file(fixture_path),
        "fixture_id": fixture_doc.get("fixture_id"),
        "briefs": len(fixture_doc["briefs"]),
        "strata": dict(sorted(strata.items())),
        "tones": dict(sorted(tones.items())),
    }


def _bridge_block(scope: str, reason: str) -> dict:
    return {
        "timeout_ms": BRIDGE_TIMEOUT_MS,
        "source": ("commerce/src/server/ai/copy-preview.ts "
                   "COPY_PREVIEW_TIMEOUT_MS"),
        "bridge_workload_scope": scope,
        "bridge_viability": "not-assessed",
        "reason": reason,
    }


def build_manifest(fixture_doc: dict, fixture_path: Path, *,
                   repeats: int = 3, arm: str = "renderer") -> dict:
    if arm != "renderer":
        raise ValueError(f"arm {arm!r} needs the model path; use "
                         "build_model_manifest")
    if repeats < 1:
        raise ValueError("repeats must be >= 1")

    briefs = [run_brief(entry, repeats) for entry in fixture_doc["briefs"]]
    digest_source = {brief["id"]: {name: brief["channels"][name]["payload"]
                                   for name in CHANNEL_ORDER}
                     for brief in briefs}
    payload_sha = hashlib.sha256(json.dumps(
        digest_source, ensure_ascii=False, sort_keys=True).encode("utf-8")
    ).hexdigest()

    strata = Counter(entry["stratum"] for entry in fixture_doc["briefs"])
    tones = Counter(entry["tone"] for entry in fixture_doc["briefs"])
    unsupported = sum(
        len(channel["claim_ledger"]["unsupported"])
        for brief in briefs for channel in brief["channels"].values())
    placeholders = sum(
        len(channel["placeholder_hits"])
        for brief in briefs for channel in brief["channels"].values())
    telegram_max = max(
        (brief["channels"]["telegram_announcement"]["lengths"]
         ["rendered_chars"] for brief in briefs), default=0)
    metas = [brief["channels"]["seo_copy"]["lengths"]
             ["meta_description_chars"] for brief in briefs]
    metas_at_target = sum(
        1 for brief in briefs
        if brief["channels"]["seo_copy"]["lengths"]["meta_meets_target"])
    channel_total = sum(len(brief["channels"]) for brief in briefs)
    channel_valid = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if channel["schema_valid"])

    return {
        "tool": TOOL,
        "version": VERSION,
        "arm": arm,
        "mode": "execute",
        "persisted": False,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "environment": environment_snapshot(),
        "fixtures": _fixture_block(fixture_doc, fixture_path),
        "model": None,
        "provider": "mock",
        "decoding": None,
        "bridge": _bridge_block(
            "render + engine + contracts for all three channels of one "
            "brief, excluding Node spawn overhead",
            "Arm A is deterministic; per-channel timing alone never "
            "establishes model or bridge viability."),
        "latency_notes": list(BENCHMARK_NOTES),
        "summary": {
            "briefs": len(briefs),
            "strata": dict(sorted(strata.items())),
            "tones": dict(sorted(tones.items())),
            "channels": channel_total,
            "contract_valid_channels": channel_valid,
            "contract_valid_briefs": sum(1 for brief in briefs
                                         if brief["ok"]),
            "all_channels_valid": all(brief["ok"] for brief in briefs),
            "critical_unsupported_claims": unsupported,
            "placeholder_hits": placeholders,
            "telegram_rendered_max_chars": telegram_max,
            "telegram_cap": MAX_TEXT_CHARS,
            "meta_description_chars": {
                "min": min(metas) if metas else None,
                "max": max(metas) if metas else None,
                "contract_bounds": [50, SEO_META_DESCRIPTION_MAX],
                "target_bounds": [SEO_META_DESCRIPTION_MIN,
                                  SEO_META_DESCRIPTION_MAX],
                "at_or_above_target": metas_at_target,
                "below_target": len(metas) - metas_at_target,
            },
            "reproducible": True,
            "payload_sha256": payload_sha,
        },
        "briefs": briefs,
    }


def _model_summary(briefs: list, model_block: dict, retries: int) -> dict:
    channel_total = len(briefs) * len(CHANNEL_ORDER)
    channel_valid = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if channel["schema_valid"] and channel_ok(channel))
    failed_channels = [
        {"brief": brief["id"], "channel": name,
         "error": channel.get("error"),
         "attempts": len(channel.get("attempts") or [])}
        for brief in briefs for name, channel in brief["channels"].items()
        if not channel_ok(channel)]
    unsupported = sum(
        len(channel["claim_ledger"]["unsupported"])
        for brief in briefs for channel in brief["channels"].values())
    placeholders = sum(
        len(channel["placeholder_hits"])
        for brief in briefs for channel in brief["channels"].values())
    length_fail = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if channel["length_failures"])
    vocabulary_fail = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if channel["vocabulary"])
    hygiene_fail = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if channel["hygiene"])
    invented_fail = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if channel["invented_facts"])
    contract_fail = sum(
        1 for brief in briefs for channel in brief["channels"].values()
        if not channel["schema_valid"])
    attempts = channel_total + retries
    telegram_max = max(
        (brief["channels"]["telegram_announcement"]["lengths"].get(
            "rendered_chars", 0) for brief in briefs), default=0)
    return {
        "briefs": len(briefs),
        "channels": channel_total,
        "contract_valid_channels": channel_valid,
        "contract_valid_briefs": sum(1 for brief in briefs if brief["ok"]),
        "all_channels_valid": all(brief["ok"] for brief in briefs),
        "successful_run_rate": round(channel_valid / channel_total, 4)
        if channel_total else 0.0,
        "refusal_rate": round(1 - channel_valid / channel_total, 4)
        if channel_total else 0.0,
        "retries": retries,
        "attempts": attempts,
        "critical_unsupported_claims": unsupported,
        "placeholder_hits": placeholders,
        "channel_contract_failures": contract_fail,
        "channel_length_failures": length_fail,
        "vocabulary_failures": vocabulary_fail,
        "hygiene_failures": hygiene_fail,
        "invented_fact_failures": invented_fail,
        "failed_channels": failed_channels,
        "telegram_rendered_max_chars": telegram_max,
        "telegram_cap": MAX_TEXT_CHARS,
        "model": model_block.get("name"),
        "model_digest": model_block.get("digest"),
    }


def build_model_manifest(fixture_doc: dict, fixture_path: Path, *,
                         arm: str, engine_factory, repeats: int = 1,
                         model_metadata: dict) -> dict:
    """Shared manifest shape for Arms B and C."""
    if arm not in MODEL_ARMS:
        raise ValueError(f"unknown model arm {arm!r}")
    if repeats < 1:
        raise ValueError("repeats must be >= 1")

    engine, recorder = engine_factory()
    briefs = []
    for entry in fixture_doc["briefs"]:
        record = run_model_brief(entry, engine)
        record["repeats"] = repeats
        briefs.append(record)

    retries = sum(brief["retries"] for brief in briefs)
    digest_source = {
        brief["id"]: {name: brief["channels"][name]["payload"]
                      for name in CHANNEL_ORDER}
        for brief in briefs}
    payload_sha = hashlib.sha256(json.dumps(
        digest_source, ensure_ascii=False, sort_keys=True).encode("utf-8")
    ).hexdigest()

    model_block = dict(model_metadata)
    model_block["arm_label"] = MODEL_ARMS[arm]["label"]

    whole = [brief["latency_ms"]["bridge_workload_total"]["p50"]
             for brief in briefs
             if brief["latency_ms"]["bridge_workload_total"]["p50"]]
    warm = whole[1:] if len(whole) > 1 else whole
    per_channel = {
        name: latency_summary([
            value for brief in briefs
            for value in brief["latency_ms"]["per_channel"][name]["samples"]])
        for name in CHANNEL_ORDER}

    return {
        "tool": TOOL,
        "version": VERSION,
        "arm": arm,
        "arm_label": MODEL_ARMS[arm]["label"],
        "mode": "execute",
        "persisted": False,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "environment": environment_snapshot(include_models=True),
        "fixtures": _fixture_block(fixture_doc, fixture_path),
        "provider": "ollama",
        "model": model_block,
        "decoding": {
            "temperature": MODEL_TEMPERATURE,
            "seed": MODEL_SEED,
            "num_ctx": MODEL_NUM_CTX,
            "num_predict": MODEL_MAX_TOKENS,
            "format": "channel contract JSON Schema (engine behaviour)",
            "retry_policy": "1 retry per channel on any failure; both "
                            "attempts recorded, never repaired",
            "max_attempts_per_channel": MODEL_MAX_ATTEMPTS,
            "per_call_timeout_s": MODEL_TIMEOUT_S,
            "endpoint": OLLAMA_BASE_URL,
        },
        "bridge": _bridge_block(
            "three model calls plus engine/contracts for one brief, "
            "excluding Node spawn overhead and retries",
            "Per-channel or summed model timing on this host does not "
            "establish that the B7 bridge (single 20 s request, cold "
            "model possible) would succeed."),
        "latency_notes": list(BENCHMARK_NOTES),
        "latency": {
            "cold_first_call_ms": (recorder[0]["wall_ms"]
                                   if recorder else None),
            "warm_whole_request": latency_summary(warm),
            "whole_request_all_briefs": latency_summary(whole),
            "per_channel": per_channel,
            "ollama_calls": len(recorder),
            "calls_over_bridge_timeout": sum(
                1 for call in recorder
                if call.get("wall_ms", 0) > BRIDGE_TIMEOUT_MS),
        },
        "reliability": {
            "attempts": sum(len(channel.get("attempts") or [])
                            for brief in briefs
                            for channel in brief["channels"].values()),
            "retries": retries,
            "failed_attempts": sum(
                1 for brief in briefs
                for channel in brief["channels"].values()
                for attempt in (channel.get("attempts") or [])
                if not attempt["ok"]),
            "retried_channels": [
                {"brief": brief["id"], "channel": name}
                for brief in briefs
                for name, channel in brief["channels"].items()
                if len(channel.get("attempts") or []) > 1],
        },
        "summary": _model_summary(briefs, model_block, retries),
        "briefs": briefs,
    }


# --- paths / CLI ------------------------------------------------------------

def _inside_repo(path: Path) -> bool:
    resolved = path.resolve()
    root = ROOT.resolve()
    return resolved == root or root in resolved.parents


def _default_out(arm: str) -> Path:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return DEFAULT_OUT_DIR / f"copy-benchmark-{arm}-{stamp}.json"


def _plan(fixture_doc: dict, fixture_path: Path, out_path: Path,
          repeats: int, arm: str) -> dict:
    plan = {
        "tool": TOOL,
        "version": VERSION,
        "mode": "dry-run",
        "arm": arm,
        "writes": False,
        "repeats": repeats,
        "fixtures": _fixture_block(fixture_doc, fixture_path),
        "output_path_if_run": str(out_path),
        "bridge": {"timeout_ms": BRIDGE_TIMEOUT_MS,
                   "bridge_viability": "not-assessed"},
        "notes": list(BENCHMARK_NOTES),
    }
    if arm in MODEL_ARMS:
        plan["model"] = {"name": MODEL_ARMS[arm]["model"],
                         "arm_label": MODEL_ARMS[arm]["label"],
                         "queried": False}
        plan["decoding"] = {"temperature": MODEL_TEMPERATURE,
                            "seed": MODEL_SEED,
                            "num_ctx": MODEL_NUM_CTX,
                            "num_predict": MODEL_MAX_TOKENS,
                            "max_attempts_per_channel": MODEL_MAX_ATTEMPTS}
        plan["daemon"] = "not contacted in dry-run"
    return plan


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="B7 copy-quality benchmark (Arm A renderer; Arms B/C "
                    "local Ollama). Host-only; dry-run by default.")
    parser.add_argument("--arm", default="renderer",
                        help="renderer | dorna1 (Arm B) | qwen (Arm C)")
    parser.add_argument("--fixtures", default=str(DEFAULT_FIXTURES),
                        help="fixture JSON path")
    parser.add_argument("--out", default=None,
                        help="manifest path (must be outside the repository; "
                             "default /tmp/b7-copy-benchmark/...)")
    parser.add_argument("--repeats", type=int, default=None,
                        help="timed repetitions per brief (default 3 for "
                             "renderer, 1 for model arms)")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--run", action="store_true",
                      help="execute the selected arm and write the manifest")
    mode.add_argument("--dry-run", action="store_true",
                      help="print the plan only (default)")
    args = parser.parse_args(argv)

    if args.arm not in ARMS:
        print(f"{TOOL}: arm {args.arm!r} is not implemented; available: "
              f"{list(ARMS)}.", file=sys.stderr)
        return 2
    repeats = args.repeats if args.repeats is not None else (
        3 if args.arm == "renderer" else 1)
    if repeats < 1:
        print(f"{TOOL}: --repeats must be >= 1", file=sys.stderr)
        return 2

    fixture_path = Path(args.fixtures)
    out_path = Path(args.out) if args.out else _default_out(args.arm)
    if _inside_repo(out_path):
        print(f"{TOOL}: refusing to write inside the repository "
              f"({out_path}); benchmark output belongs under /tmp.",
              file=sys.stderr)
        return 2

    try:
        fixture_doc = load_fixture(fixture_path)
    except (OSError, ValueError) as exc:
        print(f"{TOOL}: fixture error: {exc}", file=sys.stderr)
        return 2

    if not args.run:
        print(json.dumps(_plan(fixture_doc, fixture_path, out_path,
                               repeats, args.arm),
                         ensure_ascii=False, indent=2))
        return 0

    model_name = MODEL_ARMS.get(args.arm, {}).get("model")
    try:
        if args.arm == "renderer":
            manifest = build_manifest(fixture_doc, fixture_path,
                                      repeats=repeats, arm=args.arm)
        else:
            metadata = collect_model_metadata(model_name)
            manifest = build_model_manifest(
                fixture_doc, fixture_path, arm=args.arm,
                engine_factory=lambda: build_model_engine(model_name),
                repeats=repeats, model_metadata=metadata)
            manifest["environment"]["disk"] = _disk()
    except (RuntimeError, ValueError, OSError,
            fc.FashionInputError) as exc:
        print(f"{TOOL}: run failed: {type(exc).__name__}: {exc}",
              file=sys.stderr)
        return 1

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2),
                        encoding="utf-8")
    print(json.dumps({"tool": TOOL, "arm": args.arm,
                      "written": str(out_path),
                      "fixture_sha256": manifest["fixtures"]["sha256"],
                      "summary": manifest["summary"]},
                     ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
