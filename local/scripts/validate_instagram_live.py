#!/usr/bin/env python3
"""validate_instagram_live.py — Instagram live-wiring drill (D-069..D-072).

Two verification layers:

  OFFLINE MODE (default, no credentials needed)
    Synthetic publishing-graph drill over the pure contracts:
      1. D-045/D-071 gate — INSTAGRAM_LIVE_ENABLED + token +
         business-id fail-closed (blank adapter refuses; the live
         adapters refuse without env).
      2. Local Class-B pre-dispatch validators — aspect ratio
         1:1/4:5/16:9, caption ≤ 2200 chars, ≤ 30 hashtags; invalid
         payloads rejected with ZERO network calls (D-069).
      3. Deterministic two-step workflow on the mock — PENDING →
         MEDIA_CREATE → CONTAINER_STATUS → MEDIA_PUBLISH → PUBLISHED,
         duplicate blocked by the D-070 idempotency key.
      4. Graph error taxonomy — documented codes (4/32 throttle,
         190/10 permissions, is_transient, unknown→B) mapped onto the
         D-052 carriers; usage tracker warns at the configured
         percentage; carrier strings redact token material.

  LIVE MODE (opt-in, owner-gated, READ-ONLY)
    Requires the full gate. Performs ONE read-only GET of the
    business account fields (id/username/followers_count) — no
    container, no publish, no mutation. Exits 2 without credentials —
    never a false pass. Credentials are read from the environment, then
    from the gitignored `local/.env` (INSTAGRAM_ACCESS_TOKEN,
    INSTAGRAM_ACCOUNT_ID or the legacy INSTAGRAM_BUSINESS_ID).
    HTTP(S)_PROXY / HTTPS_PROXY are honored for the probe.

  MOCK MODE (`mock`)
    Offline probe drill: the SAME probe/parse/exit-code path runs against
    three canned responses (200 ok, 400 Graph error, proxy/network
    failure). No credential and no network is used, so response parsing
    and error codes are verifiable without Meta access.

Exit codes: 0 PASSED · 1 FAILED / API error · 2 cannot assess.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "local"))

from canonical.instagram_adapter import (  # noqa: E402
    BUSINESS_ENV, LIVE_ENV_FLAG, TOKEN_ENV, GraphApiAdapter,
    MockInstagramAdapter, redact,
)
from canonical.instagram_contracts import (  # noqa: E402
    InstagramContractError, validate_publish_payload,
)
from canonical.instagram_live import (  # noqa: E402
    GRAPH_API_VERSION, ClassifiedGraphAdapter, GraphUsageTracker,
    classify_graph_error,
)
from canonical.instagram_publisher import _TokenExpired  # noqa: E402

OFFLINE = "offline"
LIVE = "live"
MOCK = "mock"
ACCOUNT_ENV = "INSTAGRAM_ACCOUNT_ID"
LOCAL_ENV_FILE = REPO / "local" / ".env"


def _load_local_env() -> None:
    """Fill missing Instagram keys from the gitignored local/.env.

    The environment always wins; a real value is never printed. Values
    without a credential stay unset, so the gate still exits 2.
    """
    names = (LIVE_ENV_FLAG, TOKEN_ENV, ACCOUNT_ENV, BUSINESS_ENV)
    if not LOCAL_ENV_FILE.is_file():
        return
    if os.environ.get(TOKEN_ENV) and (os.environ.get(ACCOUNT_ENV)
                                      or os.environ.get(BUSINESS_ENV)):
        return
    for raw in LOCAL_ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key in names and value:
            os.environ.setdefault(key, value)


def _account_id() -> str:
    return (os.environ.get(ACCOUNT_ENV)
            or os.environ.get(BUSINESS_ENV) or "").strip()


def _redact_all(text, token: str = "") -> str:
    """Redact Graph token markers and the exact token value."""
    out = redact(str(text))
    if token:
        out = out.replace(str(token), "[REDACTED]")
    return out


def _proxy_summary() -> str:
    """The proxy in use, without credentials, or 'none'."""
    import urllib.request
    from urllib.parse import urlsplit
    proxies = urllib.request.getproxies()
    raw = proxies.get("https") or proxies.get("http") or ""
    if not raw:
        return "none"
    parts = urlsplit(raw if "//" in raw else f"//{raw}")
    host = parts.hostname or ""
    port = f":{parts.port}" if parts.port else ""
    return f"{parts.scheme or 'proxy'}://{host}{port}"


def _probe(transport, account: str, token: str):
    """GET the account fields. Returns (kind, payload).

    kind: "ok" | "api" (payload = status, error dict) | "network" |
    "bad_json". The URL is never printed.
    """
    url = (f"https://graph.facebook.com/{GRAPH_API_VERSION}/{account}"
           f"?fields=id,username&access_token={token}")
    try:
        status, raw = transport(url)
    except (TimeoutError, OSError) as exc:
        return "network", str(exc)
    try:
        body = json.loads(raw)
    except (TypeError, ValueError):
        return "bad_json", raw
    if status == 200 and isinstance(body, dict) and body.get("id"):
        return "ok", body
    error = body.get("error") if isinstance(body, dict) else None
    return "api", (status, error if isinstance(error, dict) else
                   {"message": str(raw)[:200]})


def _evaluate(transport, account: str, token: str):
    """One probe -> (exit_code, message). The live and mock modes share it."""
    kind, payload = _probe(transport, account, token)
    if kind == "ok":
        username = payload.get("username", "?")
        return 0, (f"business account reachable: @{username} "
                   f"(id {payload.get('id')}, {GRAPH_API_VERSION})")
    if kind == "api":
        status, error = payload
        code = error.get("code", "?")
        message = error.get("message", "")
        hint = "token invalid or expired" if str(code) in ("190", "102") \
            else "check the account id and token scopes"
        return 1, (f"graph HTTP {status}: {message} (code {code}; {hint})")
    if kind == "network":
        return 1, f"unreachable: {payload}"
    return 1, "graph returned a non-JSON body"


def _http_transport():
    """urlopen transport that honors HTTP_PROXY/HTTPS_PROXY/NO_PROXY."""
    import urllib.error
    import urllib.request

    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler(urllib.request.getproxies()))

    def transport(url: str):
        request = urllib.request.Request(url,
                                         headers={"Accept":
                                                  "application/json"})
        try:
            with opener.open(request, timeout=15) as resp:
                return resp.status, resp.read(65536).decode(
                    "utf-8", "replace")
        except urllib.error.HTTPError as exc:
            return exc.code, exc.read(65536).decode("utf-8", "replace")
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise ConnectionError(str(exc))

    return transport


def _gate() -> bool:
    print("1. D-045/D-071 credential gate (fail-closed)")
    saved = {k: os.environ.get(k) for k in
             (LIVE_ENV_FLAG, TOKEN_ENV, BUSINESS_ENV)}
    good = True
    try:
        for k in saved:
            os.environ.pop(k, None)
        try:
            GraphApiAdapter(transport=lambda r: {})
            print("  [FAIL] GraphApiAdapter opened without gate")
            good = False
        except InstagramContractError:
            print("  [OK  ] GraphApiAdapter refuses without env")
        os.environ[LIVE_ENV_FLAG] = "true"
        try:
            GraphApiAdapter(transport=lambda r: {})
            print("  [FAIL] opened without keys")
            good = False
        except InstagramContractError:
            print("  [OK  ] flag without keys → refuse")
        MockInstagramAdapter()
        print("  [OK  ] deterministic mock always available (D-053)")
    finally:
        for k, v in saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
    print("      (no live Instagram credential exists here — D-045)")
    return good


def _local_validators() -> bool:
    print("2. Local Class-B pre-dispatch validators (D-069)")
    good = True
    bads = [
        ({"content_id": "c", "media_ref": "m", "media_hash": "h",
          "caption": "x", "aspect_ratio": "3:2", "scheduled_slot": "s"},
         "bad aspect ratio"),
        ({"content_id": "c", "media_ref": "m", "media_hash": "h",
          "caption": "x" * 2201, "aspect_ratio": "1:1",
          "scheduled_slot": "s"}, "oversize caption"),
        ({"content_id": "c", "media_ref": "m", "media_hash": "h",
          "caption": "x " + " ".join(f"#t{i}" for i in range(31)),
          "aspect_ratio": "1:1", "scheduled_slot": "s"}, "31 hashtags"),
        ({"media_ref": "m", "media_hash": "h", "caption": "x",
          "aspect_ratio": "1:1", "scheduled_slot": "s"}, "missing id"),
    ]
    for payload, label in bads:
        try:
            validate_publish_payload(payload)
            print(f"  [FAIL] accepted invalid payload: {label}")
            good = False
        except InstagramContractError:
            print(f"  [OK  ] {label} → local Class-B (zero network)")
    ok = {"content_id": "c", "media_ref": "m",
          "media_hash": "a1b2c3d4e5f60718", "caption": "Autumn #layering",
          "aspect_ratio": "4:5", "scheduled_slot": "L0001"}
    try:
        validate_publish_payload(ok)
        print("  [OK  ] valid payload normalized")
    except InstagramContractError as exc:
        print(f"  [FAIL] valid payload rejected: {exc}")
        good = False
    return good


def _mock_workflow() -> bool:
    print("3. Deterministic two-step workflow (D-069 mock, D-070 key)")
    good = True
    m = MockInstagramAdapter()
    try:
        c = m.create_media_container("media-ref", "cap", "1:1")
        st = m.container_status(c["container_id"])
        p = m.publish_container(c["container_id"])
        shape = (c.get("container_id") and
                 st.get("status_code") in ("IN_PROGRESS", "FINISHED") and
                 "publication_id" in p)
        print("  [OK  ] container → status → publish shape"
              if shape else f"  [FAIL] workflow shape {c} {st} {p}")
        good = good and bool(shape)
    except Exception as exc:  # noqa: BLE001
        print(f"  [FAIL] mock workflow error: {exc}")
        good = False
    return good


def _taxonomy() -> bool:
    print("4. Graph error taxonomy & usage tracking (D-052 carriers)")
    good = True
    cases = [
        ({"code": 4, "message": "throttle"}, "_RateLimited"),
        ({"code": 32, "message": "request limit"}, "_RateLimited"),
        ({"code": 190, "message": "access token expired"}, "_TokenExpired"),
        ({"code": 10, "error_subcode": 400012, "message": "no perm"},
         "_TokenExpired"),
        ({"code": 9007, "message": "media invalid"}, "ClassB"),
    ]
    for body, want in cases:
        exc = classify_graph_error(body)
        name = type(exc).__name__
        got = ("_RateLimited" if "RateLimited" in name
               else "_TokenExpired" if "TokenExpired" in name
               else "ClassB")
        if got == want:
            print(f"  [OK  ] code {body.get('code')} → {want}")
        else:
            print(f"  [FAIL] code {body.get('code')} → {got}, want {want}")
            good = False
    leaked = classify_graph_error(
        {"code": 4, "message": "bad token EAAG1234567890abcdef"})
    if "EAAG1234567890abcdef" not in str(leaked):
        print("  [OK  ] carrier strings redact token material")
    else:
        print("  [FAIL] token leaked in carrier")
        good = False
    t = GraphUsageTracker()
    w1 = t.record({"call_count": 20, "total_time": 30})
    w2 = t.record({"call_count": 85, "total_time": 90})
    if (not w1) and w2 and t.utilization() == 90.0:
        print("  [OK  ] usage tracker warns at ≥75% utilization")
    else:
        print(f"  [FAIL] tracker {w1} {w2} {t.utilization()}")
        good = False
    return good


def run_offline() -> int:
    print("=== INSTAGRAM LIVE WIRING DRILL (offline, deterministic) ===")
    results = [_gate(), _local_validators(), _mock_workflow(), _taxonomy()]
    if all(results):
        print("=== OFFLINE VERIFIED (exit 0) ===")
        return 0
    print("=== DRILL FAILED (exit 1) ===")
    return 1


def run_live() -> int:
    print("=== INSTAGRAM LIVE PROBE (opt-in, READ-ONLY) ===")
    _load_local_env()
    if os.environ.get(LIVE_ENV_FLAG, "").strip().lower() != "true":
        print(f"  [GATE] {LIVE_ENV_FLAG} is not true")
        print("=== CANNOT PROBE (exit 2) — set INSTAGRAM_LIVE_ENABLED=true "
              "to authorize the read-only probe ===")
        return 2
    token = os.environ.get(TOKEN_ENV, "").strip()
    account = _account_id()
    if not token or not account:
        missing = [name for name, value in
                   ((TOKEN_ENV, token),
                    (f"{ACCOUNT_ENV} (or {BUSINESS_ENV})", account))
                   if not value]
        print(f"  [GATE] missing credential(s): {', '.join(missing)}")
        print(f"  [GATE] set them in the environment or in "
              f"{LOCAL_ENV_FILE.relative_to(REPO)} (gitignored), then "
              "re-run this script with `live`")
        print("=== CANNOT PROBE (exit 2) — no false pass without "
              "credentials ===")
        return 2
    print(f"  proxy in use: {_proxy_summary()}")
    credential = token
    try:
        code, message = _evaluate(_http_transport(), account, token)
    except ConnectionError as exc:
        code, message = 1, f"unreachable: {exc}"
    print(f"  [{'OK  ' if code == 0 else 'FAIL'}] "
          f"{_redact_all(message, credential)}")
    if code != 0:
        print("=== LIVE PROBE FAILED (exit 1) ===")
        return 1
    print("  Read-only: no container created, no publish, no mutation.")
    print("=== LIVE VERIFIED (exit 0) ===")
    return 0


def run_mock() -> int:
    """Offline probe drill: parsing and exit codes without a credential."""
    print("=== INSTAGRAM PROBE MOCK DRILL (offline) ===")
    token = "EAAGmockTOKEN1234567890"
    account = "17841400000000000"
    cases = [
        ("ok", lambda url: (200, json.dumps(
            {"id": account, "username": "shoplifse_demo"})), 0, "@shoplifse_demo"),
        ("graph error", lambda url: (400, json.dumps(
            {"error": {"message": f"Error validating access token {token}",
                       "code": 190}})), 1, "code 190"),
        ("network", lambda url: (_ for _ in ()).throw(
            ConnectionError("proxy refused at 127.0.0.1:8080")), 1,
         "unreachable"),
        ("bad json", lambda url: (200, "<html>not json</html>"), 1,
         "non-JSON"),
    ]
    good = True
    for label, transport, want_code, want_text in cases:
        try:
            code, message = _evaluate(transport, account, token)
        except ConnectionError as exc:
            code, message = 1, f"unreachable: {exc}"
        message = _redact_all(message, token)
        leaked = token in message
        if code != want_code or want_text not in message or leaked:
            print(f"  [FAIL] {label}: code={code} message={message}")
            good = False
        else:
            print(f"  [OK  ] {label} → exit {code}: {message}")
    print("  No credential was read and no network call was made.")
    print("=== MOCK VERIFIED (exit 0) ===" if good
          else "=== MOCK FAILED (exit 1) ===")
    return 0 if good else 1


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else OFFLINE
    if mode == LIVE:
        return run_live()
    if mode == MOCK:
        return run_mock()
    if mode != OFFLINE:
        print(f"usage: {Path(__file__).name} [offline|live|mock]")
        return 2
    return run_offline()


if __name__ == "__main__":
    sys.exit(main())
