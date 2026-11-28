#!/usr/bin/env python3
"""B7 Step 1 — local-only fashion copy preview CLI (dry-run, read-only).

Reads one or more product-attribute briefs from stdin and prints the three
approved copy drafts (Instagram caption / Telegram announcement / SEO copy)
as ONE JSON document on stdout.

Isolation contract — enforced here, not left to convention:

  - provider   : the deterministic `MockAiProvider` only; no Ollama, no
                 cloud adapter, no credentials.
  - policy     : `MOCK_ROUTING_POLICY` (mock-only route table) is passed
                 explicitly, so no route key can resolve to a daemon.
  - network    : socket connects are sealed for the whole process; any
                 attempt raises and the run fails closed.
  - database   : no lifecycle/store/DB object is constructed, `mode` is
                 pinned to "dry-run" — nothing can be persisted.
  - disk       : nothing is written (stdout/stderr only).
  - shell      : no subprocess/os.system.
  - auto-save  : none; drafts exist only in the JSON this process prints.

stdin shapes accepted:

  1. a single brief object        {"title": "...", "fabric_type": ...}
  2. a JSON array of briefs       [{"title": ...}, {"title": ...}]
  3. NDJSON, one brief per line   {"title": ...}\n{"title": ...}

Brief fields: title, fabric_type, season (required), notes, tone, product_id
(optional). `tone` is one of luxury | casual | trendy (default: luxury).

Exit codes:
  0  every brief produced contract-valid drafts for all three channels
  1  generation or contract/divergence failure — fail-closed, no drafts
     are printed, the error description goes to stderr
  2  stdin/usage error (empty, malformed JSON, unknown brief field)
"""

from __future__ import annotations

import json
import socket
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCAL = ROOT / "local"
if str(LOCAL) not in sys.path:
    sys.path.insert(0, str(LOCAL))


class NetworkBlocked(RuntimeError):
    """Raised when any code path tries to open a network socket."""


def _seal_network() -> None:
    """Fail-closed network isolation for the whole process.

    Sealed BEFORE the canonical modules are imported, so an accidental
    daemon/http adapter import could not reach the network either.
    """

    real_socket = socket.socket

    class _SealedSocket(real_socket):  # type: ignore[misc, valid-type]
        def connect(self, *args, **kwargs):
            raise NetworkBlocked(
                "network access is disabled in fashion_copy_preview")

        def connect_ex(self, *args, **kwargs):
            raise NetworkBlocked(
                "network access is disabled in fashion_copy_preview")

        def sendto(self, *args, **kwargs):
            raise NetworkBlocked(
                "network access is disabled in fashion_copy_preview")

    def _no_connection(*_args, **_kwargs):
        raise NetworkBlocked(
            "network access is disabled in fashion_copy_preview")

    socket.socket = _SealedSocket  # type: ignore[assignment]
    socket.create_connection = _no_connection  # type: ignore[assignment]


_seal_network()

from canonical import fashion_copy as fc  # noqa: E402
from canonical.ai_contracts import validate_ai_output  # noqa: E402
from canonical.ai_runtime import MOCK_ROUTING_POLICY, MockAiProvider, ModelRouter  # noqa: E402
from canonical.telegram_contracts import MAX_TEXT_CHARS as TELEGRAM_CAP  # noqa: E402

BRIEF_FIELDS = ("title", "fabric_type", "season", "notes", "tone",
                "product_id")
REQUIRED_FIELDS = ("title", "fabric_type", "season")


class InputError(ValueError):
    """Malformed stdin/usage — exit 2."""


def _parse_stdin(raw: str):
    text = raw.strip()
    if not text:
        raise InputError(
            "stdin is empty; expected a JSON brief object, a JSON array of "
            "briefs, or NDJSON")
    try:
        doc = json.loads(text)
    except json.JSONDecodeError as whole_err:
        items = []
        for lineno, line in enumerate(text.splitlines(), 1):
            line = line.strip()
            if not line:
                continue
            try:
                items.append(json.loads(line))
            except json.JSONDecodeError as line_err:
                raise InputError(
                    f"stdin is not valid JSON ({whole_err.msg} at char "
                    f"{whole_err.pos}); NDJSON line {lineno} is invalid: "
                    f"{line_err.msg} at column {line_err.colno}")
        if not items:
            raise InputError("stdin contains no briefs")
        return items
    if isinstance(doc, dict):
        return [doc]
    if isinstance(doc, list):
        if not doc:
            raise InputError("stdin JSON array is empty")
        return doc
    raise InputError(
        "stdin JSON must be a brief object or an array of brief objects, "
        f"got {type(doc).__name__}")


def _brief_from(item, index: int) -> fc.FashionBrief:
    if not isinstance(item, dict):
        raise InputError(
            f"brief[{index}] must be a JSON object, got {type(item).__name__}")
    unknown = sorted(set(item) - set(BRIEF_FIELDS))
    if unknown:
        raise InputError(
            f"brief[{index}] has unknown field(s) {unknown}; allowed fields: "
            f"{list(BRIEF_FIELDS)}")
    missing = [f for f in REQUIRED_FIELDS if f not in item]
    if missing:
        raise InputError(f"brief[{index}] is missing required field(s) {missing}")
    try:
        return fc.FashionBrief(**item).validated()
    except fc.FashionInputError as exc:
        raise InputError(f"brief[{index}] invalid: {exc} (Class B)")


def _channel_drafts(engine: fc.FashionCopywritingEngine,
                    brief: fc.FashionBrief):
    """Generate + re-validate all channels; raise on ANY failure."""
    pack = engine.generate_pack(brief, mode="dry-run")
    if not pack.ok:
        failures = [f"{name}: {rep.error or rep.divergences}"
                    for name, rep in pack.reports.items() if not rep.ok]
        raise RuntimeError(
            "generation failed — " + "; ".join(failures or ["unknown"]))

    channels = {}
    for name in fc.CHANNEL_ORDER:
        spec = fc.CHANNELS[name]
        report = pack.reports[name]
        if report.proposal is None:
            raise RuntimeError(f"{name}: no proposal produced")
        payload = report.proposal.payload
        result = validate_ai_output(spec["schema_id"], payload)
        if not result.get("valid"):
            raise RuntimeError(
                f"{name}: contract {spec['schema_id']} rejected the draft: "
                f"{result.get('errors')}")
        entry = {
            "task_type": spec["task_type"],
            "schema_id": spec["schema_id"],
            "template_id": spec["template_id"],
            "schema_valid": True,
            "provider": report.proposal.provider,
            "model": report.proposal.model,
            "draft": payload,
        }
        if name == "telegram_announcement":
            rendered = fc.telegram_render(
                payload.get("announcement_fa", ""),
                payload.get("hashtags") or [],
                payload.get("cta_fa", ""))
            entry["rendered_text"] = rendered
            entry["rendered_chars"] = len(rendered)
            entry["channel_cap"] = TELEGRAM_CAP
        if name == "seo_copy":
            entry["meta_description_chars"] = len(
                payload.get("meta_description_fa", ""))
        channels[name] = entry
    return pack, channels


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv:
        if argv[0] in ("-h", "--help"):
            print(__doc__)
            return 0
        print(f"fashion_copy_preview: unexpected argument(s) {argv}; this "
              "tool reads briefs from stdin only", file=sys.stderr)
        return 2

    try:
        briefs = [_brief_from(item, i) for i, item
                  in enumerate(_parse_stdin(sys.stdin.read()))]
    except InputError as exc:
        print(f"fashion_copy_preview: input error: {exc}", file=sys.stderr)
        return 2

    engine = fc.FashionCopywritingEngine(
        ModelRouter({"mock": MockAiProvider()}, policy=MOCK_ROUTING_POLICY))

    out = {
        "tool": "fashion_copy_preview",
        "version": 1,
        "mode": "dry-run",
        "persisted": False,
        "isolation": {
            "provider": "mock",
            "model": "mock-1",
            "routing_policy": "mock-only",
            "network": "sealed",
            "database": "not-connected",
            "disk_writes": False,
            "shell_execution": False,
            "auto_save": False,
        },
        "channel_order": list(fc.CHANNEL_ORDER),
        "briefs": [],
    }

    for index, brief in enumerate(briefs):
        try:
            pack, channels = _channel_drafts(engine, brief)
        except Exception as exc:  # fail-closed: one bad brief aborts the run
            print(f"fashion_copy_preview: brief[{index}] "
                  f"({brief.title!r}) failed: {type(exc).__name__}: {exc}",
                  file=sys.stderr)
            return 1
        out["briefs"].append({
            "index": index,
            "entity_key": brief.key(),
            "brief": brief.context(),
            "ok": pack.ok,
            "channels": channels,
        })

    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
