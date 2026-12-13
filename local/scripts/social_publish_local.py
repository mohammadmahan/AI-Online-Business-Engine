#!/usr/bin/env python3
"""B7 local mock publishing CLI (D-195) — the Commerce ↔ canonical bridge.

Reads ONE JSON request from stdin, prints ONE JSON document on stdout.

Actions: stage | approve | dispatch | status.

Isolation contract (enforced here, not by convention):

  - no arguments: everything comes from stdin, so no request value can
    become a command-line token;
  - network: socket connects are sealed unless the Telegram live path is
    explicitly enabled, so an accidental live client fails closed instead
    of reaching a provider;
  - live adapters (D-196 Phase 2/3): used ONLY when the channel flag is
    true AND its credentials are set. Telegram live needs
    `TELEGRAM_BOT_TOKEN`; Instagram live needs `INSTAGRAM_ACCESS_TOKEN`
    and `INSTAGRAM_ACCOUNT_ID` (or the legacy `INSTAGRAM_BUSINESS_ID`).
    With a flag off, the deterministic mock adapter is used, unchanged.
    A true flag with missing credentials refuses (`*_NOT_CONFIGURED`)
    instead of inventing a mock receipt;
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
TRUE_VALUES = ("1", "true", "yes", "on")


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


def _flag_enabled(name: str) -> bool:
    return str(os.environ.get(name, "")).strip().lower() in TRUE_VALUES


def _live_transport(token: str):
    """Injected transport for LiveTelegramAdapter.

    A JSON body goes as `application/json`. When the body names an existing
    LOCAL file (photo/video/document), the call becomes a multipart upload,
    so no public image URL is needed (D-196). Returns {"status_code", "body"}
    and never prints the token.
    """
    import mimetypes
    import os
    import urllib.error
    import urllib.request
    import uuid

    from canonical.telegram_adapter import redact

    def _multipart(body, file_field, file_path):
        boundary = "----d196" + uuid.uuid4().hex
        chunks = []
        for key, value in body.items():
            if key == file_field or value is None or value == "":
                continue
            if isinstance(value, (dict, list)):
                # The Bot API takes `reply_markup` as a JSON string in a
                # multipart body; Python's repr is not JSON.
                value = json.dumps(value, ensure_ascii=False)
            chunks.append(
                f'--{boundary}\r\nContent-Disposition: form-data; '
                f'name="{key}"\r\n\r\n{value}\r\n'.encode("utf-8"))
        filename = os.path.basename(file_path)
        ctype = (mimetypes.guess_type(filename)[0]
                 or "application/octet-stream")
        chunks.append(
            f'--{boundary}\r\nContent-Disposition: form-data; '
            f'name="{file_field}"; filename="{filename}"\r\n'
            f'Content-Type: {ctype}\r\n\r\n'.encode("utf-8"))
        with open(file_path, "rb") as handle:
            chunks.append(handle.read())
        chunks.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))
        return boundary, b"".join(chunks)

    def transport(request):
        body = request.get("json") or {}
        file_field = next(
            (key for key in ("photo", "video", "document")
             if isinstance(body.get(key), str) and os.path.isfile(body[key])),
            "")
        if file_field:
            boundary, payload = _multipart(body, file_field,
                                           body[file_field])
            req = urllib.request.Request(
                request["url"], data=payload,
                headers={"Content-Type":
                         f"multipart/form-data; boundary={boundary}"})
        else:
            req = urllib.request.Request(
                request["url"],
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return {"status_code": resp.status,
                        "body": resp.read(65536).decode("utf-8", "replace")}
        except urllib.error.HTTPError as exc:
            return {"status_code": exc.code,
                    "body": exc.read(65536).decode("utf-8", "replace")}
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise ConnectionError(
                redact(str(exc), extra_secrets=[token]))

    return transport


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv:
        print("social_publish_local: unexpected argument(s); this tool reads "
              "one JSON request from stdin only", file=sys.stderr)
        return 2

    instagram_live = _flag_enabled("INSTAGRAM_LIVE_ENABLED")
    telegram_live = _flag_enabled("TELEGRAM_LIVE_ENABLED")
    token = str(os.environ.get("TELEGRAM_BOT_TOKEN", "")).strip()
    if telegram_live and not token:
        _emit({"ok": False, "code": "TELEGRAM_NOT_CONFIGURED",
               "failure_class": "B",
               "message": "TELEGRAM_LIVE_ENABLED is set but "
                          "TELEGRAM_BOT_TOKEN is empty"})
        return 0
    ig_token = str(os.environ.get("INSTAGRAM_ACCESS_TOKEN", "")).strip()
    ig_account = str(os.environ.get("INSTAGRAM_ACCOUNT_ID")
                     or os.environ.get("INSTAGRAM_BUSINESS_ID")
                     or "").strip()
    if instagram_live and (not ig_token or not ig_account):
        missing = [name for name, value in
                   (("INSTAGRAM_ACCESS_TOKEN", ig_token),
                    ("INSTAGRAM_ACCOUNT_ID (or INSTAGRAM_BUSINESS_ID)",
                     ig_account)) if not value]
        _emit({"ok": False, "code": "INSTAGRAM_NOT_CONFIGURED",
               "failure_class": "B",
               "message": "INSTAGRAM_LIVE_ENABLED is set but "
                          + ", ".join(missing) + " is empty"})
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

    instagram_factory = None
    if instagram_live:
        from instagram_graph_live import LiveInstagramGraphAdapter

        instagram_factory = lambda: LiveInstagramGraphAdapter(  # noqa: E731
            token=ig_token, account_id=ig_account)

    adapter_factory = None
    if telegram_live:
        from canonical.telegram_adapter import LiveTelegramAdapter

        transport = _live_transport(token)
        adapter_factory = lambda: LiveTelegramAdapter(  # noqa: E731
            transport=transport, token=token)
    if not telegram_live and not instagram_live:
        _seal_network()
        # No injection: the ledger resolves its own Mock adapters at send
        # time, so callers that replace those symbols keep working.

    from canonical.social_publish_local import (  # noqa: E402
        SocialPublishError, SocialPublishLedger)

    try:
        ledger = SocialPublishLedger(
            telegram_adapter_factory=adapter_factory,
            instagram_adapter_factory=instagram_factory,
            live_telegram=telegram_live)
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
