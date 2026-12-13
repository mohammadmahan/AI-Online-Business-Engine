"""D-196 Phase 3 — live Instagram two-step publish (mocked Meta API).

Covers the real adapter (`LiveInstagramGraphAdapter`) and its HTTP transport
with injected canned responses: no network, no credential.
"""
import json
import os
import sys
import tempfile
import unittest


def _decode(value: str) -> str:
    """Percent-decode a form value ('+' is a space; %XX is a byte)."""
    out, i = [], 0
    while i < len(value):
        char = value[i]
        if char == "+":
            out.append(" ")
            i += 1
        elif char == "%" and i + 2 < len(value) + 1:
            try:
                out.append(chr(int(value[i + 1:i + 3], 16)))
                i += 3
            except ValueError:
                out.append(char)
                i += 1
        else:
            out.append(char)
            i += 1
    return "".join(out)


def parse_form(data: bytes) -> dict:
    """Minimal application/x-www-form-urlencoded parser (no urllib import)."""
    out = {}
    for pair in data.decode("utf-8").split("&"):
        if not pair:
            continue
        key, _, value = pair.partition("=")
        out.setdefault(_decode(key), []).append(_decode(value))
    return out

REPO = os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(REPO, "local"))
sys.path.insert(0, os.path.join(REPO, "local", "services"))
sys.path.insert(0, os.path.join(REPO, "local", "scripts"))

from canonical.instagram_adapter import (  # noqa: E402
    ContainerNotReady, poll_until_ready,
)
from canonical.instagram_contracts import InstagramContractError  # noqa: E402
from instagram_graph_live import (  # noqa: E402
    LiveInstagramGraphAdapter, build_graph_transport, build_opener,
)
from canonical.instagram_live import GRAPH_API_VERSION  # noqa: E402
from canonical.instagram_publisher import (  # noqa: E402
    InstagramOutboxPublisher, _JsonVault, _TokenExpired,
)
from services.sync_engine import EventStore, ProvenanceEngine  # noqa: E402

ACCOUNT = "17841400000000000"
TOKEN = "EAAGtestTOKEN1234567890abcdef"


class FakeTransport:
    """Canned Graph responses, in order; records every request."""

    def __init__(self, responses):
        self.responses = list(responses)
        self.requests = []

    def __call__(self, request):
        self.requests.append(request)
        if not self.responses:
            raise AssertionError(f"unexpected request {request}")
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


class StubOpener:
    """Captures the built urllib Request instead of opening a socket."""

    def __init__(self, body=None):
        self.body = body or {}
        self.requests = []

    def open(self, request, timeout=None):
        self.requests.append(request)
        payload = json.dumps(self.body).encode()

        class Response:
            status = 200

            def read(self, _n=None):
                return payload

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        return Response()


class AdapterFlowTests(unittest.TestCase):
    def test_two_step_flow_with_polling(self):
        transport = FakeTransport([
            {"id": "CONTAINER_1"},                 # POST media
            {"status_code": "IN_PROGRESS"},         # poll 1
            {"status_code": "IN_PROGRESS"},         # poll 2
            {"status_code": "FINISHED"},            # poll 3
            {"id": "MEDIA_1"},                      # POST media_publish
        ])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        container = adapter.create_media_container(
            "https://cdn.example/p.jpg", "Spring drop #linen", "4:5")
        self.assertEqual(container, {"container_id": "CONTAINER_1",
                                     "status_code": "IN_PROGRESS"})
        status = poll_until_ready(adapter, container["container_id"],
                                  max_polls=5, sleep_fn=lambda _s: None,
                                  backoff_s=0.0)
        self.assertEqual(status["status_code"], "FINISHED")
        published = adapter.publish_container(container["container_id"])
        self.assertEqual(published["publication_id"], "MEDIA_1")

        paths = [r["path"] for r in transport.requests]
        self.assertEqual(paths[0], f"{GRAPH_API_VERSION}/{ACCOUNT}/media")
        self.assertTrue(all(p == f"{GRAPH_API_VERSION}/CONTAINER_1"
                            for p in paths[1:4]))
        self.assertEqual(paths[4],
                         f"{GRAPH_API_VERSION}/{ACCOUNT}/media_publish")
        self.assertEqual(transport.requests[0]["payload"]["image_url"],
                         "https://cdn.example/p.jpg")
        self.assertEqual(transport.requests[0]["payload"]["caption"],
                         "Spring drop #linen")
        self.assertEqual(transport.requests[4]["payload"]["creation_id"],
                         "CONTAINER_1")
        self.assertEqual(transport.requests[0]["method"], "POST")
        self.assertEqual(transport.requests[1]["method"], "GET")

    def test_publisher_stores_media_id_as_receipt(self):
        tmp = tempfile.mkdtemp(prefix="ig-live-")
        store = EventStore(path=os.path.join(tmp, "events.json"))
        publisher = InstagramOutboxPublisher(
            store, _JsonVault(os.path.join(tmp, "vault.json")),
            provenance=ProvenanceEngine(os.path.join(tmp, "prov.json")))
        transport = FakeTransport([
            {"id": "CONTAINER_9"},
            {"status_code": "FINISHED"},
            {"id": "MEDIA_9"},
        ])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        payload = {"content_id": "c-1", "media_ref": "https://cdn/x.jpg",
                   "media_hash": "a1b2c3d4e5f6a7b8",
                   "caption": "Hello #cotton", "aspect_ratio": "1:1",
                   "scheduled_slot": "slot-1"}
        result = publisher.publish(payload, adapter,
                                   sleep_fn=lambda _s: None, backoff_s=0.0)
        self.assertEqual(result["outcome"], "published")
        self.assertEqual(result["publication_id"], "MEDIA_9")

    def test_container_poll_budget_is_bounded(self):
        transport = FakeTransport([
            {"id": "C1"}] + [{"status_code": "IN_PROGRESS"}] * 3)
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        cid = adapter.create_media_container(
            "https://cdn/x.jpg", "cap", "1:1")["container_id"]
        with self.assertRaises(ContainerNotReady):
            poll_until_ready(adapter, cid, max_polls=3,
                             sleep_fn=lambda _s: None, backoff_s=0.0)

    def test_error_container_status_is_terminal(self):
        transport = FakeTransport([
            {"id": "C1"}, {"status_code": "ERROR"}])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        cid = adapter.create_media_container(
            "https://cdn/x.jpg", "cap", "1:1")["container_id"]
        with self.assertRaises(InstagramContractError):
            poll_until_ready(adapter, cid, max_polls=3)


class AdapterRefusalTests(unittest.TestCase):
    def test_invalid_aspect_ratio_refused_before_network(self):
        transport = FakeTransport([])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        with self.assertRaises(InstagramContractError) as caught:
            adapter.create_media_container("https://cdn/x.jpg", "cap", "3:2")
        self.assertIn("aspect ratio", str(caught.exception))
        self.assertEqual(transport.requests, [])

    def test_local_image_reference_refused(self):
        transport = FakeTransport([])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        with self.assertRaises(InstagramContractError) as caught:
            adapter.create_media_container("/tmp/local.jpg", "cap", "4:5")
        self.assertIn("public http", str(caught.exception))
        self.assertEqual(transport.requests, [])

    def test_missing_credentials_refused(self):
        with self.assertRaises(InstagramContractError):
            LiveInstagramGraphAdapter("", ACCOUNT, FakeTransport([]))
        with self.assertRaises(InstagramContractError):
            LiveInstagramGraphAdapter(TOKEN, "", FakeTransport([]))

    def test_expired_token_classified_and_redacted(self):
        transport = FakeTransport([
            {"error": {"code": 190,
                       "message": f"Error validating access token {TOKEN}"}}])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        with self.assertRaises(_TokenExpired) as caught:
            adapter.create_media_container("https://cdn/x.jpg", "cap", "1:1")
        message = str(caught.exception)
        self.assertNotIn(TOKEN, message)
        self.assertIn("190", message)

    def test_rate_limit_classified(self):
        from canonical.instagram_adapter import _RateLimited
        transport = FakeTransport([
            {"error": {"code": 4, "message": "too many calls"}}])
        adapter = LiveInstagramGraphAdapter(TOKEN, ACCOUNT, transport)
        with self.assertRaises(_RateLimited):
            adapter.create_media_container("https://cdn/x.jpg", "cap", "1:1")


class HttpTransportTests(unittest.TestCase):
    def test_posts_form_encoded_media_request(self):
        opener = StubOpener({"id": "CONTAINER_X"})
        transport = build_graph_transport(opener=opener)
        body = transport({"method": "POST",
                          "path": f"{GRAPH_API_VERSION}/{ACCOUNT}/media",
                          "payload": {"image_url": "https://cdn/x.jpg",
                                      "caption": "hi #a"},
                          "access_token": TOKEN})
        self.assertEqual(body["id"], "CONTAINER_X")
        request = opener.requests[0]
        self.assertTrue(request.full_url.startswith(
            f"https://graph.facebook.com/{GRAPH_API_VERSION}/{ACCOUNT}/media"))
        self.assertEqual(request.get_method(), "POST")
        self.assertIn("application/x-www-form-urlencoded",
                      request.headers.get("Content-type", ""))
        form = parse_form(request.data)
        self.assertEqual(form["image_url"], ["https://cdn/x.jpg"])
        self.assertEqual(form["caption"], ["hi #a"])
        self.assertEqual(form["access_token"], [TOKEN])

    def test_get_status_uses_query_and_hides_token_in_errors(self):
        class BoomOpener:
            def open(self, request, timeout=None):
                raise ConnectionError(
                    f"refused {request.full_url}")

        transport = build_graph_transport(opener=BoomOpener())
        with self.assertRaises(ConnectionError) as caught:
            transport({"method": "GET",
                       "path": f"{GRAPH_API_VERSION}/C1",
                       "payload": {"fields": "status_code"},
                       "access_token": TOKEN})
        self.assertNotIn(TOKEN, str(caught.exception))

    def test_proxy_environment_is_honored(self):
        saved = {k: os.environ.get(k) for k in
                 ("HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY")}
        try:
            os.environ["HTTPS_PROXY"] = "http://127.0.0.1:8899"
            os.environ.pop("NO_PROXY", None)
            opener = build_opener()
            proxies = [getattr(h, "proxies", {}) for h in opener.handlers
                       if getattr(h, "proxies", None)]
            self.assertTrue(any(p.get("https") == "http://127.0.0.1:8899"
                                for p in proxies), proxies)
        finally:
            for key, value in saved.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value


if __name__ == "__main__":
    unittest.main()
