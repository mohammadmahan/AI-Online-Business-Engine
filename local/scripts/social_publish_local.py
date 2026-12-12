#!/usr/bin/env python3
"""B7 local mock publishing CLI (D-195) — the Commerce ↔ canonical bridge.

Reads ONE JSON request from stdin, prints ONE JSON document on stdout.

Actions: stage | approve | dispatch | status.

Isolation contract (enforced here, not by convention):

  - no arguments: everything comes from stdin, so no request value can
    become a command-line token;
  - network: socket connects are sealed for the whole process, so an
    accidental live client fails closed instead of reaching a provider;
  - live adapters: if `INSTAGRAM_LIVE_ENABLED` or `TELEGRAM_LIVE_ENABLED`
    is set to a true value the run is REFUSED — this tool only ever uses
    the mock adapters;
  - database: no PostgreSQL client and no `DATABASE_URL` is read; the
    ledger is the D-027 event store + D-026 provenance files under
    `SOCIAL_PUBLISH_STATE_DIR` (default: `local/volumes/social-publish`);
  - credentials: none are read, requested or printed;
  - Commerce data: read-only. Nothing here writes a product row.

Exit codes: 0 handled (including a deterministic refusal, which carries
`ok:false` and a stable code), 1 unhandled error, 2 malformed input.
"""

from __future__ import annotations

import json
import os
import socket
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCAL = ROOT / "local"
for entry in (str(LOCAL), str(LOCAL / "services")):
    if entry not in sys.path:
        sys.path.insert(0, entry)

LIVE_FLAGS = ("INSTAGRAM_LIVE_ENABLED", "TELEGRAM_LIVE_ENABLED")


def _seal_network() -> None:
    real_socket = socket.socket

    class _SealedSocket(real_socket):  # type: ignore[misc, valid-type]
        def connect(self, *args, **kwargs):
            raise RuntimeError("network access is disabled in "
                               "social_publish_local")

        def connect_ex(self, *args, **kwargs):
            raise RuntimeError("network access is disabled in "
                               "social_publish_local")

    def _no_connection(*_args, **_kwargs):
        raise RuntimeError("network access is disabled in "
                           "social_publish_local")

    socket.socket = _SealedSocket  # type: ignore[assignment]
    socket.create_connection = _no_connection  # type: ignore[assignment]


def _emit(document: dict) -> None:
    print(json.dumps(document, ensure_ascii=False, indent=2))


def _live_flag_set() -> str:
    for name in LIVE_FLAGS:
        value = str(os.environ.get(name, "")).strip().lower()
        if value in ("1", "true", "yes", "on"):
            return name
    return ""


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv:
        print("social_publish_local: unexpected argument(s); this tool reads "
              "one JSON request from stdin only", file=sys.stderr)
        return 2

    flag = _live_flag_set()
    if flag:
        _emit({"ok": False, "code": "LIVE_NOT_ALLOWED", "failure_class": "B",
               "message": f"{flag} is set; this tool is mock-only"})
        return 0

    try:
        raw = sys.stdin.read()
        request = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError as exc:
        print(f"social_publish_local: malformed JSON: {exc}", file=sys.stderr)
        return 2
    if not isinstance(request, dict):
        print("social_publish_local: the request must be a JSON object",
              file=sys.stderr)
        return 2

    _seal_network()

    from canonical.social_publish_local import (  # noqa: E402
        SocialPublishError, SocialPublishLedger)

    try:
        ledger = SocialPublishLedger()
        _emit(ledger.handle(request))
        return 0
    except SocialPublishError as exc:
        _emit({"ok": False, "code": exc.code,
               "failure_class": exc.failure_class, "message": str(exc)})
        return 0
    except Exception as exc:  # noqa: BLE001 — report, never hide
        _emit({"ok": False, "code": "LEDGER_ERROR", "failure_class": "A",
               "message": f"{type(exc).__name__}: {str(exc)[:300]}"})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
