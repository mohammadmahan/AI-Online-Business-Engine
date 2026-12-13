"""D-196 Phase 3 — live Instagram Graph API adapter (two-step publish).

The shipped D-071 `GraphApiAdapter` and the D-072 `ClassifiedGraphAdapter`
already define the workflow:

    POST /{version}/{account}/media        -> container id
    GET  /{version}/{container}?fields=... -> status_code (poll to FINISHED)
    POST /{version}/{account}/media_publish-> media id

This module adds ONLY the missing piece: a real HTTPS transport with proxy
support, plus a thin adapter that maps the Graph response shapes
(`{"id": ...}`, `{"status_code": ...}`) onto the D-069 adapter contract
(`container_id`, `publication_id`).

Guarantees kept from D-045/D-071:

  - construction requires an explicit token and account id (the CLI decides
    when to construct it); without them it refuses — never a default token;
  - the access token goes in the request query, never into an exception
    message: every error string is redacted with the exact token value;
  - `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` are honored (`getproxies()`);
  - an invalid aspect ratio is refused locally, before any network call.

`image_url` must be publicly reachable by Meta. A localhost URL fails at
Meta with a clear Graph error; this module does not upload bytes.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Callable, Dict, Optional
from urllib.parse import urlencode

from canonical.instagram_adapter import redact
from canonical.instagram_contracts import (
    REQUIRED_ASPECT_RATIO_LABELS, InstagramContractError,
)
from canonical.instagram_live import (
    GRAPH_API_VERSION, ClassifiedGraphAdapter, GraphUsageTracker,
)

__all__ = [
    "GRAPH_BASE", "build_graph_transport", "build_opener",
    "LiveInstagramGraphAdapter",
]

GRAPH_BASE = "https://graph.facebook.com"


def _redact_token(text, token: str) -> str:
    out = redact(str(text))
    if token:
        out = out.replace(str(token), "[REDACTED]")
    return out


def build_opener(proxies: Optional[Dict[str, str]] = None):
    """urllib opener that reads the standard proxy environment.

    `proxies=None` means `getproxies()` (HTTP_PROXY/HTTPS_PROXY/NO_PROXY).
    """
    mapping = urllib.request.getproxies() if proxies is None else proxies
    return urllib.request.build_opener(
        urllib.request.ProxyHandler(mapping))


def build_graph_transport(version: str = GRAPH_API_VERSION,
                          timeout: float = 20.0,
                          opener=None) -> Callable[[Dict], Dict]:
    """Transport for `GraphApiAdapter`/`ClassifiedGraphAdapter`.

    Receives {"method", "path", "payload", "access_token"} where `path`
    already carries the version (ClassifiedGraphAdapter prefixes it) and
    returns the parsed JSON body. A Graph error body is returned as-is so
    the caller's classifier maps it; no token reaches an exception.
    """

    def transport(request: Dict) -> Dict:
        token = str(request.get("access_token") or "")
        path = str(request.get("path") or "").lstrip("/")
        if not path.startswith("v"):
            path = f"{version}/{path}"
        method = str(request.get("method") or "GET").upper()
        params = {k: v for k, v in (request.get("payload") or {}).items()
                  if v is not None and v != ""}
        params["access_token"] = token
        url = f"{GRAPH_BASE}/{path}"
        active = opener or build_opener()
        try:
            if method == "GET":
                req = urllib.request.Request(
                    f"{url}?{urlencode(params)}",
                    headers={"Accept": "application/json"})
            else:
                req = urllib.request.Request(
                    url, data=urlencode(params).encode("utf-8"),
                    headers={"Accept": "application/json",
                             "Content-Type":
                             "application/x-www-form-urlencoded"})
            try:
                with active.open(req, timeout=timeout) as resp:
                    status = resp.status
                    raw = resp.read(65536).decode("utf-8", "replace")
            except urllib.error.HTTPError as exc:
                status = exc.code
                raw = exc.read(65536).decode("utf-8", "replace")
        except (TimeoutError, OSError) as exc:
            # Never surface a URL that carries the token.
            raise ConnectionError(_redact_token(exc, token)) from None
        try:
            body = json.loads(raw)
        except ValueError:
            if status == 429:
                raise ConnectionError(
                    _redact_token("429 rate limited (non-JSON)", token))
            if status >= 500:
                raise TimeoutError(
                    _redact_token(f"{status} server error (non-JSON)", token))
            raise InstagramContractError(
                _redact_token(f"graph HTTP {status} non-JSON body", token))
        if isinstance(body, dict):
            body.setdefault("__status__", status)
            return body
        raise InstagramContractError(
            _redact_token("graph returned a non-object JSON body", token))

    return transport


class LiveInstagramGraphAdapter(ClassifiedGraphAdapter):
    """The D-069 two-step workflow over the real Graph API.

    Token + account are passed explicitly by the CLI (it has already made
    the D-071 owner decision); nothing is read from the environment here.
    """

    name = "graph_api_live"

    def __init__(self, token: str, account_id: str,
                 transport: Optional[Callable[[Dict], Dict]] = None,
                 version: str = GRAPH_API_VERSION):
        token = str(token or "").strip()
        account_id = str(account_id or "").strip()
        if not token or not account_id:
            raise InstagramContractError(_redact_token(
                "live Instagram adapter needs INSTAGRAM_ACCESS_TOKEN and "
                "INSTAGRAM_ACCOUNT_ID/INSTAGRAM_BUSINESS_ID", token))
        self._token = token
        self.business_id = account_id
        self.version = version
        self._transport = transport or build_graph_transport(version)
        self.usage = GraphUsageTracker()
        self.usage_warned = False

    # -- D-069 workflow steps ------------------------------------------------

    def create_media_container(self, media_ref: str, caption: str,
                               aspect_ratio: str) -> Dict:
        if aspect_ratio not in REQUIRED_ASPECT_RATIO_LABELS:
            raise InstagramContractError(
                f"unsupported aspect ratio {aspect_ratio!r} — expected one "
                f"of {sorted(REQUIRED_ASPECT_RATIO_LABELS)} "
                "(D-069, local Class-B)")
        if not str(media_ref or "").startswith(("http://", "https://")):
            raise InstagramContractError(_redact_token(
                "image_url must be a public http(s) URL for a live "
                "Instagram publish; got a local reference", self._token))
        body = self._dispatch("POST", f"{self.business_id}/media", {
            "image_url": media_ref, "caption": caption})
        container_id = body.get("id")
        if not container_id:
            raise InstagramContractError(_redact_token(
                "graph media create returned no container id", self._token))
        return {"container_id": str(container_id),
                "status_code": "IN_PROGRESS"}

    def container_status(self, container_id: str) -> Dict:
        body = self._dispatch("GET", str(container_id),
                              {"fields": "status_code"})
        return {"container_id": container_id,
                "status_code": str(body.get("status_code", ""))}

    def publish_container(self, container_id: str) -> Dict:
        body = self._dispatch(
            "POST", f"{self.business_id}/media_publish",
            {"creation_id": container_id})
        media_id = body.get("id")
        if not media_id:
            raise InstagramContractError(_redact_token(
                "graph media_publish returned no media id", self._token))
        return {"publication_id": str(media_id),
                "container_id": container_id}
