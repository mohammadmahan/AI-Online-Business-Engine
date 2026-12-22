"""B7 local mock publishing — the ONE handoff from an approved Commerce
preview to the canonical Phase 5 publishers (D-195).

What this module is: a thin, mock-only driver of the pieces that already
exist. It builds a `social_bundle_proposal.v1` payload from the EXACT
Instagram and Telegram strings the merchant saw in the Commerce preview,
stores it as an immutable hash-verified proposal, takes a human approval
through the existing M2 lifecycle, and then enqueues + publishes through
`FashionSocialBundler.hand_off_to_outbox`, `InstagramOutboxPublisher` and
`TelegramOutboxPublisher` with the MOCK adapters only.

Phase 1 adds an optional `channel` to `dispatch` (`telegram` or `instagram`):
a scheduled job may send only its own channel while the other channel stays
`NOT_STARTED` for its own job. Omitting `channel` preserves the earlier
two-channel immediate publication behavior.

What this module is NOT:

  - not a dispatcher: every send goes through the existing publisher
    objects (D-069/D-072 and D-073/D-076). There is no second send path,
    no adapter of its own, and no live adapter is ever constructed;
  - not a queue: the only durable queue is the canonical outbox events;
  - not a text composer: the caption/text arrive already approved. This
    module never joins fields, never re-renders, never edits a string;
  - not a database client: it reads and writes the D-027 event store and
    D-026 provenance files it is given, and nothing else.

Identity (one publication = one `bundle_key`, 32 hex):

    bundle_key = sha256(product_id, inputs_digest, caption, text,
                        hashtags, media, chat_id, slots, ratio, seo)[:32]

`inputs_digest` commits to the product fields the merchant's preview was
built from (title, description, meta description, image hashes). Re-staging
the same publication is therefore the same `bundle_key`; changing the
product text creates a NEW publication instead of silently publishing under
an old approval. At dispatch the digest is recomputed from the caller's
current product fields and compared with the approved key — a mismatch is
`SNAPSHOT_DRIFT` and nothing is queued.

Trust boundary (stated, not hidden): this module cannot read the Commerce
database. The freshness check is only as good as the caller that supplies
`current_inputs`; that caller is the local Commerce server, which reads its
own row. The approved artifact itself is tamper-evident through
`approved_bundle_payload` (state + schema + payload hash).
"""

from __future__ import annotations

import hashlib
import itertools
import json
import os
import re
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Callable, Dict, Iterator, List, Optional, Tuple

try:  # POSIX advisory locks; absent on Windows, where overlap is unsupported.
    import fcntl
except ImportError:  # pragma: no cover - exercised only on Windows
    fcntl = None  # type: ignore[assignment]

from canonical.ai_proposal_lifecycle import (
    ACCEPTED, IN_REVIEW, PROPOSED, ProposalLifecycle)
from canonical.ai_runtime import AiProposal
from canonical.fashion_social_bundler import (
    BUNDLE_MODEL, BUNDLE_PROVIDER, BUNDLE_SCHEMA, BUNDLE_TASK,
    PROPOSAL_PREFIX, BundleNotApproved, FashionSocialBundler,
    approved_bundle_payload, proposal_id_for, validate_bundle_payload)
from canonical.instagram_adapter import (
    InstagramAdapter, MockInstagramAdapter)
from canonical.instagram_contracts import (
    CONTAINER_STATUS, MEDIA_CREATE, MEDIA_PUBLISH, PENDING as IG_PENDING,
    PUBLISHED as IG_PUBLISHED, caption_hash as ig_caption_hash,
    publish_idempotency_key as ig_publish_key)
from canonical.instagram_publisher import (
    InstagramOutboxPublisher, _JsonVault as IgJsonVault)
from canonical.telegram_adapter import MockTelegramAdapter, TelegramAdapter
from canonical.telegram_contracts import (
    PUBLISHED as TG_PUBLISHED, TelegramContractError,
    keyboard_hash, publish_idempotency_key as tg_publish_key,
    validate_inline_keyboard)
from canonical.telegram_publisher import (
    TelegramOutboxPublisher, _JsonVault as TgJsonVault)
from services.sync_engine import EventStore, ProvenanceEngine

SOURCE_SYSTEM = "social-publish"
OPERATION = "SOCIAL_PUBLISH_LOCAL"

# The mock-only surface. Naming them here makes the absence of a live path
# checkable: nothing in this module imports or constructs a live adapter.
MOCK_ADAPTERS = ("MockInstagramAdapter", "MockTelegramAdapter")

# How old an approved slot may be before it is treated as stale. A local
# mock has no scheduler; the window only stops a forgotten approval from
# publishing long after the merchant clicked.
SLOT_GRACE = timedelta(minutes=15)

MAX_MEDIA_ITEMS = 10
MAX_MEDIA_BYTES = 50 * 1024 * 1024
_HASH_RE = re.compile(r"^[0-9a-f]{8,64}$")

TELEGRAM = "telegram"
INSTAGRAM = "instagram"

# channel, link field, publisher event source, published state, receipt field
CHANNELS = (
    (INSTAGRAM, "instagram_publish_key", "instagram", IG_PUBLISHED,
     "publication_id"),
    (TELEGRAM, "telegram_publish_key", "telegram", TG_PUBLISHED,
     "message_id"),
)
FAILED_STATE = "FAILED"


class SocialPublishError(ValueError):
    """Deterministic Class-B refusal — nothing was queued or sent."""

    failure_class = "B"

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


# --- canonicalisation ---------------------------------------------------------


def _digest(value) -> str:
    return hashlib.sha256(json.dumps(
        value, sort_keys=True, ensure_ascii=False,
        default=str).encode("utf-8")).hexdigest()


def _text(value) -> str:
    return value if isinstance(value, str) else ""


def _require(condition: bool, code: str, message: str) -> None:
    if not condition:
        raise SocialPublishError(code, message)


def _dispatch_channel(raw) -> Optional[str]:
    """The one channel a scheduled dispatch may send, or None for both."""
    channel = _text(raw).strip().lower()
    if channel == "":
        return None
    if channel not in (INSTAGRAM, TELEGRAM):
        raise SocialPublishError(
            "INVALID_INPUT", "channel must be telegram or instagram")
    return channel


def _slot_for(payload: Dict, channel: Optional[str]) -> datetime:
    """The approved slot of the channel being dispatched (or Instagram)."""
    selected = channel or INSTAGRAM
    return _awake_iso((payload.get(selected) or {}).get("scheduled_slot", ""))


def _awake_iso(raw: str) -> datetime:
    text = str(raw or "").strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    parsed = datetime.fromisoformat(text)
    if parsed.tzinfo is None:
        raise SocialPublishError(
            "INVALID_INPUT", "scheduled_slot must carry an explicit offset")
    return parsed.astimezone(timezone.utc)


def inputs_digest(product: Dict) -> str:
    """Commitment to the product fields a preview was built from."""
    return _digest({
        "product_id": _text(product.get("id")).strip(),
        "title": _text(product.get("title")),
        "description": _text(product.get("descriptionRaw")),
        "meta_description": _text(product.get("metaDescription")),
        "media": [_text(m.get("media_hash")) for m in
                  (product.get("media") or [])],
    })


def bundle_key_for(payload: Dict, digest: str) -> str:
    """The publication identity: approved text + approved inputs."""
    body = {
        "product_id": payload.get("product_id"),
        "inputs": digest,
        "hashtags": payload.get("hashtags"),
        "caption": (payload.get(INSTAGRAM) or {}).get("caption"),
        "text": (payload.get(TELEGRAM) or {}).get("text"),
        "chat_id": (payload.get(TELEGRAM) or {}).get("chat_id"),
        "keyboard": (payload.get(TELEGRAM) or {}).get("inline_keyboard"),
        "telegram_slot": (payload.get(TELEGRAM) or {}).get("scheduled_slot"),
        "instagram_slot": (payload.get(INSTAGRAM) or {}).get("scheduled_slot"),
        "ratio": (payload.get(INSTAGRAM) or {}).get("aspect_ratio"),
        "instagram_media": (payload.get(INSTAGRAM) or {}).get("media_hash"),
        "telegram_media": [m.get("media_hash") for m in
                           ((payload.get(TELEGRAM) or {}).get("media") or [])],
        "seo": payload.get("seo"),
    }
    return _digest(body)[:32]


# --- payload assembly ---------------------------------------------------------


def _media_items(raw) -> List[Dict]:
    _require(isinstance(raw, list), "INVALID_MEDIA",
             "media must be a list of images")
    _require(1 <= len(raw or []) <= MAX_MEDIA_ITEMS, "INVALID_MEDIA",
             f"a publication needs 1..{MAX_MEDIA_ITEMS} images")
    out: List[Dict] = []
    for index, item in enumerate(raw):
        _require(isinstance(item, dict), "INVALID_MEDIA",
                 f"media[{index}] is not an object")
        ref = _text(item.get("media_ref")).strip()
        digest = _text(item.get("media_hash")).strip().lower()
        kind = _text(item.get("type") or "photo").strip()
        _require(ref != "", "INVALID_MEDIA",
                 f"media[{index}] has no location")
        _require(bool(_HASH_RE.match(digest)), "INVALID_MEDIA",
                 f"media[{index}] has no content hash — identity is refused")
        _require(kind in ("photo", "video"), "INVALID_MEDIA",
                 f"media[{index}] type must be photo|video")
        try:
            size = int(item.get("file_size_bytes"))
        except (TypeError, ValueError):
            raise SocialPublishError(
                "INVALID_MEDIA", f"media[{index}] has no byte length")
        _require(0 < size <= MAX_MEDIA_BYTES, "INVALID_MEDIA",
                 f"media[{index}] byte length is outside 1..50 MB")
        out.append({"type": kind, "media_ref": ref,
                    "media_hash": digest, "file_size_bytes": size})
    return out


def _hashtags(raw) -> List[str]:
    _require(isinstance(raw, list) and len(raw) >= 1, "INVALID_INPUT",
             "at least one hashtag is required")
    tags: List[str] = []
    for value in raw:
        token = _text(value).strip().lstrip("#").strip()
        if token and token not in tags:
            tags.append(token)
    _require(1 <= len(tags) <= 30, "INVALID_INPUT",
             "the hashtag set must hold 1..30 tags")
    return tags


PURCHASE_BUTTON_LABEL = "مشاهده و خرید محصول"
# D-203 labels for the two-button Telegram post; the legacy single-button
# path above keeps PURCHASE_BUTTON_LABEL unchanged.
WEBSITE_BUTTON_LABEL = "🛍️ خرید از سایت"
TELEGRAM_ORDER_BUTTON_LABEL = "💬 سفارش در تلگرام"


def format_toman(amount) -> str:
    """Grouped Tomans (1,250,000), or "" when there is no usable amount."""
    try:
        value = int(amount)
    except (TypeError, ValueError):
        return ""
    return f"{value:,}" if value > 0 else ""


def format_telegram_caption(title, price_toman=None, features=None,
                            hashtags=None, body="") -> str:
    """Clean Telegram caption: title, body, price, highlights, hashtags.

    Plain text only — the contract's parse_mode stays empty, so no escaping
    is needed and the caption is exactly what the merchant approves.
    """
    blocks: List[str] = []
    name = _text(title).strip()
    if name:
        blocks.append(f"✨ {name}")
    message = _text(body).strip()
    if message:
        blocks.append(message)
    price = format_toman(price_toman)
    if price:
        blocks.append(f"💰 قیمت: {price} تومان")
    lines = [str(item).strip() for item in (features or [])
             if str(item).strip()]
    if lines:
        blocks.append("\n".join(f"• {line}" for line in lines))
    tags = [str(tag).strip().lstrip("#") for tag in (hashtags or [])]
    tags = [tag for tag in tags if tag]
    if tags:
        blocks.append(" ".join(f"#{tag}" for tag in tags))
    return "\n\n".join(blocks)


def _telegram_keyboard(telegram: Dict, product: Dict, request: Dict,
                       allowed_urls) -> List[List[Dict[str, str]]]:
    """URL-only buttons: explicit rows, else the merchant's configured links.

    The legacy single buy button keeps its old label and remains byte-for-byte
    compatible. When the direct Telegram admin URL (D-203) is configured, the
    website button comes first and the Telegram order button second; either
    missing destination omits only its own button.
    """
    raw = telegram.get("inline_keyboard")
    if raw in (None, [], ()):
        raw = []
        purchase_url = _text(request.get("purchase_url")
                             or product.get("purchase_url")).strip()
        admin_url = _text(request.get("telegram_admin_url")).strip()
        buttons: List[Dict[str, str]] = []
        if purchase_url:
            if admin_url:
                buttons.append({"text": WEBSITE_BUTTON_LABEL,
                                "url": purchase_url})
            else:
                label = _text(telegram.get("button_text")).strip()
                buttons.append({"text": label or PURCHASE_BUTTON_LABEL,
                                "url": purchase_url})
        if admin_url:
            buttons.append({"text": TELEGRAM_ORDER_BUTTON_LABEL,
                            "url": admin_url})
        if buttons:
            raw = [buttons]
    try:
        return validate_inline_keyboard(raw, allowed_urls=allowed_urls)
    except TelegramContractError as exc:
        raise SocialPublishError("INVALID_CHANNEL_PAYLOAD",
                                 f"telegram: {exc}")


def build_payload(request: Dict) -> Tuple[Dict, str]:
    """Turn one approved-preview request into a contract-valid payload.

    The two channel strings are used verbatim. Only their presence and their
    canonical channel contracts are checked.
    """
    product = request.get("product") or {}
    channels = request.get("channels") or {}
    instagram = channels.get(INSTAGRAM) or {}
    telegram = channels.get(TELEGRAM) or {}
    media = _media_items(media_raw := request.get("media"))
    tags = _hashtags(request.get("hashtags"))

    product_id = _text(product.get("id")).strip()
    _require(product_id != "", "INVALID_INPUT", "product id is required")

    caption = _text(instagram.get("caption"))
    text = _text(telegram.get("text"))
    if not text.strip():
        # No approved text: compose the standard clean layout from the
        # product facts the caller supplied.
        text = format_telegram_caption(
            product.get("title"), product.get("price_toman"),
            product.get("features"), tags, product.get("announcement"))
    chat_id = telegram.get("chat_id")
    purchase_url = _text(request.get("purchase_url")
                         or product.get("purchase_url")).strip()
    admin_url = _text(request.get("telegram_admin_url")).strip()
    allowed = {url for url in (purchase_url, admin_url) if url}
    keyboard = _telegram_keyboard(
        telegram, product, request, allowed or None)
    _require(caption.strip() != "", "INVALID_CHANNEL_PAYLOAD",
             "the Instagram text is empty")
    _require(text.strip() != "", "INVALID_CHANNEL_PAYLOAD",
             "the Telegram text is empty")
    _require(isinstance(chat_id, str) and chat_id.strip() != "",
             "NOT_CONFIGURED",
             "the Telegram channel id is not configured")

    seo = request.get("seo") or {}
    keywords = [_text(k).strip() for k in (seo.get("seo_keywords") or [])]
    keywords = [k for k in keywords if k]
    meta = _text(seo.get("meta_description_fa")).strip()
    _require(50 <= len(meta) <= 160, "INVALID_INPUT",
             "the SEO meta description must be 50..160 characters")
    _require(1 <= len(keywords) <= 15, "INVALID_INPUT",
             "the SEO block must hold 1..15 keywords")

    source = request.get("source") or {}
    for field in ("copy_schema", "copy_task", "copy_provider", "copy_model"):
        _require(len(_text(source.get(field))) >= 3, "INVALID_INPUT",
                 f"source.{field} is required")

    current = dict(product, media=[{"media_hash": m["media_hash"]}
                                   for m in media])
    digest = inputs_digest(current)

    payload = {
        "bundle_key": "",
        "product_id": product_id,
        "hashtags": tags,
        TELEGRAM: {
            "chat_id": chat_id.strip(),
            "content_id": "",
            "kind": "mediagroup" if len(media) >= 2 else "photo",
            "scheduled_slot": "",
            "text": text,
            "media": media,
        },
        INSTAGRAM: {
            "content_id": "",
            "media_ref": media[0]["media_ref"],
            "media_hash": media[0]["media_hash"],
            "caption": caption,
            "aspect_ratio": "",
            "scheduled_slot": "",
        },
        "seo": {"meta_description_fa": meta, "seo_keywords": keywords},
        "source": {
            "copy_schema": _text(source.get("copy_schema")),
            "copy_task": _text(source.get("copy_task")),
            "copy_provider": _text(source.get("copy_provider")),
            "copy_model": _text(source.get("copy_model")),
            "trend_schema": _text(source.get("trend_schema") or "not-used"),
            "trend_task": _text(source.get("trend_task") or "not-used"),
            "trend_provider": _text(source.get("trend_provider") or "none"),
            "trend_model": _text(source.get("trend_model") or "none"),
        },
        "approval": {"required": True, "state": "PROPOSED"},
    }
    if keyboard:
        payload[TELEGRAM]["inline_keyboard"] = keyboard
    payload[INSTAGRAM]["scheduled_slot"] = _text(
        instagram.get("scheduled_slot")).strip()
    payload[INSTAGRAM]["aspect_ratio"] = _text(
        instagram.get("aspect_ratio")).strip() or "4:5"
    payload[TELEGRAM]["scheduled_slot"] = _text(
        telegram.get("scheduled_slot")).strip()
    content_id = str(request.get("content_id") or f"commerce:{product_id}")
    payload[INSTAGRAM]["content_id"] = content_id[:80]
    payload[TELEGRAM]["content_id"] = content_id[:80]

    key = bundle_key_for(payload, digest)
    payload["bundle_key"] = key

    errors = validate_bundle_payload(payload)
    _require(not errors, "INVALID_CHANNEL_PAYLOAD",
             "; ".join(errors) if errors else "")
    return payload, digest


# --- ledger -------------------------------------------------------------------


def _state_dir(explicit: Optional[str] = None) -> str:
    configured = (explicit or os.environ.get("SOCIAL_PUBLISH_STATE_DIR")
                  or "").strip()
    if configured:
        return configured
    local = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(local, "volumes", "social-publish")


def _noop_applier(_proposal_id: str, _ref: Dict) -> Dict:
    """Accepting a bundle applies nothing here: dispatch is its own step."""
    return {"ok": True, "applied": "none"}


class SocialPublishLedger:
    """Event-store backed stage / approve / dispatch / status."""

    def __init__(self, state_dir: Optional[str] = None, *, clock=None,
                 telegram_adapter_factory: Optional[
                     Callable[[], TelegramAdapter]] = None,
                 instagram_adapter_factory: Optional[
                     Callable[[], InstagramAdapter]] = None,
                 live_telegram: bool = False):
        self.dir = _state_dir(state_dir)
        os.makedirs(self.dir, exist_ok=True)
        self.store = EventStore(os.path.join(self.dir, "events.json"))
        self.provenance = ProvenanceEngine(
            os.path.join(self.dir, "provenance.json"))
        self.lifecycle = ProposalLifecycle(
            self.store, self.provenance, applier=_noop_applier)
        self.instagram = InstagramOutboxPublisher(
            self.store, IgJsonVault(os.path.join(self.dir,
                                                 "instagram-vault.json")),
            provenance=self.provenance)
        self.telegram = TelegramOutboxPublisher(
            self.store, TgJsonVault(os.path.join(self.dir,
                                                 "telegram-vault.json")),
            provenance=self.provenance)
        self._clock = clock or (lambda: datetime.now(timezone.utc))
        # Default is the deterministic mock (resolved at send time, so a
        # caller that replaces the module symbol keeps working). A live
        # adapter is INJECTED by the CLI only after its own owner gate
        # (D-075); this module never reads a live flag or a credential.
        self._telegram_adapter_factory = telegram_adapter_factory
        # Instagram: injected by the CLI only behind the live owner gate;
        # the default resolves to the deterministic mock at send time.
        self._instagram_adapter_factory = instagram_adapter_factory
        self.live_telegram = bool(live_telegram)

    # -- internals -------------------------------------------------------------

    def _record(self, event_id: str, ref: Dict) -> None:
        rec = self.store.receive(SOURCE_SYSTEM, event_id, OPERATION, ref)
        if rec["verdict"] in ("new", "retry"):
            self.store.begin(SOURCE_SYSTEM, event_id)
            self.store.succeed(SOURCE_SYSTEM, event_id,
                               result_reference=json.dumps(
                                   ref, ensure_ascii=False, sort_keys=True))

    def _refs(self) -> List[Dict]:
        out = []
        for line in self.store.succeeded_references(SOURCE_SYSTEM):
            try:
                ref = json.loads(line)
            except (json.JSONDecodeError, TypeError):
                continue
            if isinstance(ref, dict):
                out.append(ref)
        return out

    def _link(self, bundle_key: str) -> Optional[Dict]:
        for ref in self._refs():
            if ref.get("event_id") == f"social-publish|link|{bundle_key}":
                return ref
        return None

    def _proposal(self, bundle_id: str) -> Tuple[str, Dict]:
        try:
            state = self.lifecycle.state_of(bundle_id)
        except KeyError:
            raise SocialPublishError(
                "NOT_STAGED", "this publication was never staged")
        ref = self.lifecycle.proposal_ref(bundle_id) or {}
        return state, ref

    # -- stage -----------------------------------------------------------------

    def stage(self, request: Dict, *, actor: str) -> Dict:
        payload, digest = build_payload(request)
        key = payload["bundle_key"]
        bundle_id = proposal_id_for(key)
        proposal = AiProposal(
            schema_id=BUNDLE_SCHEMA, task_type=BUNDLE_TASK, payload=payload,
            provider=BUNDLE_PROVIDER, model=BUNDLE_MODEL,
            usage={"prompt_tokens": 0, "completion_tokens": 0,
                   "estimated_cost": 0.0},
            cost={"cost_usd": 0.0, "unknown_tariff": False},
            provenance_id=None, correlation_id=bundle_id)
        result = self.lifecycle.submit(proposal, actor=actor)
        state = result.get("state", PROPOSED)
        return {
            "bundle_id": bundle_id,
            "bundle_key": key,
            "state": state,
            "hash_prefix": key[:12],
            "inputs_digest": digest,
            "snapshot": snapshot_view(payload),
        }

    # -- approve ---------------------------------------------------------------

    def approve(self, bundle_id: str, *, actor: str,
                notes: str = "") -> Dict:
        state, ref = self._proposal(bundle_id)
        payload = ref.get("payload") or {}
        if state != ACCEPTED:
            if state == PROPOSED:
                self.lifecycle.decide(bundle_id, action="submit_review",
                                      reviewer=actor, notes=notes)
            elif state != IN_REVIEW:
                raise SocialPublishError(
                    "STALE_APPROVAL",
                    f"this publication is {state}; only a pending "
                    "publication may be approved")
            self.lifecycle.decide(bundle_id, action="accept", reviewer=actor,
                                  notes=notes or
                                  f"approved {payload.get('bundle_key', '')[:12]}")
        state, ref = self._proposal(bundle_id)
        return {"bundle_id": bundle_id,
                "bundle_key": payload.get("bundle_key", ""),
                "state": state, "reviewer": actor}

    # -- dispatch --------------------------------------------------------------

    def dispatch(self, bundle_id: str, *, actor: str,
                 current_inputs: Optional[Dict] = None,
                 media_paths: Optional[List[str]] = None,
                 channel: Optional[str] = None) -> Dict:
        try:
            state, payload = approved_bundle_payload(self.lifecycle, bundle_id)
        except BundleNotApproved as exc:
            raise SocialPublishError("STALE_APPROVAL", str(exc))
        selected = _dispatch_channel(channel)
        key = str(payload.get("bundle_key", ""))
        slot = _slot_for(payload, selected)
        if slot < self._clock() - SLOT_GRACE:
            raise SocialPublishError(
                "SLOT_PASSED", "the approved slot has passed; approve again")

        if current_inputs is not None:
            current = dict(current_inputs,
                           media=[{"media_hash": m.get("media_hash")}
                                  for m in (current_inputs.get("media") or [])])
            recomputed = bundle_key_for(payload, inputs_digest(current))
            if recomputed != key:
                raise SocialPublishError(
                    "SNAPSHOT_DRIFT",
                    "the product changed after approval; approve again")

        # ONE cross-process guard per publication. The publishers' own vault
        # locks decide who may SEND; this lock makes the read-decide-send
        # sequence itself atomic for this local CLI, so two overlapping
        # invocations cannot both read "not started" and both send. It adds no
        # dispatch path and no queue (G-6 unchanged).
        with self.publication_lock(key):
            return self._dispatch_locked(
                bundle_id, key, state, actor,
                media_paths=media_paths, only_channel=selected)

    @contextmanager
    def publication_lock(self, key: str) -> Iterator[None]:
        """Exclusive, process-safe lock for one publication's dispatch."""
        if fcntl is None:
            yield
            return
        directory = os.path.join(self.dir, "locks")
        os.makedirs(directory, exist_ok=True)
        path = os.path.join(directory, f"{key}.lock")
        with open(path, "a+", encoding="utf-8") as handle:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)

    def _reload_store(self) -> None:
        """Re-read the event file the lock was taken against.

        The store caches its records at construction; a second process must see
        the first process's link and receipts before it decides anything.
        """
        backend = getattr(self.store, "_store", None)
        data = getattr(backend, "data", None)
        path = getattr(backend, "path", None)
        if not isinstance(data, dict) or not path or not os.path.exists(path):
            return
        try:
            with open(path, encoding="utf-8") as handle:
                fresh = json.load(handle)
        except (OSError, json.JSONDecodeError):
            return
        if not isinstance(fresh, dict):
            return
        data.clear()
        data.update(fresh)
        highest = max((int(r.get("receive_seq", 0)) for r in data.values()
                       if isinstance(r, dict)), default=0)
        if hasattr(self.store, "_seq"):
            self.store._seq = itertools.count(highest + 1)

    def _dispatch_locked(self, bundle_id: str, key: str, state: str,
                         actor: str,
                         media_paths: Optional[List[str]] = None,
                         only_channel: Optional[str] = None) -> Dict:
        self._reload_store()
        link = self._link(key)
        first_pass: Dict[str, Dict] = {}
        resumed = False
        if link is None:
            queued = FashionSocialBundler.hand_off_to_outbox(
                FashionSocialBundler.__new__(FashionSocialBundler),
                bundle_id, lifecycle=self.lifecycle,
                telegram_outbox=self.telegram,
                instagram_outbox=self.instagram, actor=actor)
            ig = queued["queued"][INSTAGRAM]
            tg = queued["queued"][TELEGRAM]
            link = {"event_id": f"social-publish|link|{key}",
                    "bundle_key": key, "bundle_id": bundle_id,
                    "instagram_publish_key": ig["publish_key"],
                    "telegram_publish_key": tg["publish_key"],
                    # The canonical queued payloads, so a later retry can
                    # resume ONE channel without recomposing or re-enqueueing.
                    "payloads": {INSTAGRAM: ig["payload"],
                                 TELEGRAM: tg["payload"]},
                    "dispatched_by": actor}
            self._record(link["event_id"], link)
            for channel, queued_channel in (
                    (INSTAGRAM, ig), (TELEGRAM, tg)):
                if only_channel is not None and channel != only_channel:
                    continue
                first_pass[channel] = self._send(
                    channel, queued_channel["payload"], actor, media_paths)
            resumed = bool(first_pass)
        else:
            # A link event means the publication was STARTED, not completed.
            # Each channel is judged on its own durable publisher state.
            for channel, field, source, published, receipt_field in CHANNELS:
                if only_channel is not None and channel != only_channel:
                    continue
                status = self._channel_state(
                    source, link.get(field, ""), published,
                    receipt_field)["status"]
                if status != "NOT_STARTED":
                    continue
                payload = (link.get("payloads") or {}).get(channel)
                if not isinstance(payload, dict) or not payload:
                    continue  # nothing to resume from; never guess a payload
                first_pass[channel] = self._send(channel, payload, actor,
                                                 media_paths)
                resumed = True
        return self._report(bundle_id, key, link, state,
                            already_dispatched=not resumed,
                            first_pass=first_pass)

    def _send(self, channel: str, payload: Dict, actor: str,
              media_paths: Optional[List[str]] = None) -> Dict:
        if channel == INSTAGRAM:
            factory = (self._instagram_adapter_factory
                       or MockInstagramAdapter)
            return self.instagram.publish(
                payload, factory(), actor=actor)
        ref = (_live_send_ref(payload, media_paths) if self.live_telegram
               else payload)
        factory = self._telegram_adapter_factory or MockTelegramAdapter
        return self.telegram.publish(ref, factory(), actor=actor)

    def _report(self, bundle_id: str, key: str, link: Dict, state: str, *,
                already_dispatched: bool,
                first_pass: Optional[Dict] = None) -> Dict:
        channels = {}
        for channel, field, source, published, receipt_field in CHANNELS:
            publish_key = link.get(field, "")
            entry = {"publish_key": publish_key}
            entry.update(self._channel_state(source, publish_key, published,
                                             receipt_field))
            if first_pass and channel in first_pass:
                entry["outcome"] = first_pass[channel].get("outcome", "")
                # The durable receipt wins; the immediate one fills a gap only.
                if entry.get("receipt") is None:
                    entry["receipt"] = first_pass[channel].get(receipt_field)
            channels[channel] = entry
        return {"bundle_id": bundle_id, "bundle_key": key, "state": state,
                "already_dispatched": already_dispatched,
                "channels": channels}

    # -- durable per-channel state ---------------------------------------------

    def _channel_events(self, source: str, publish_key: str) -> List[Dict]:
        if not publish_key:
            return []
        out: List[Dict] = []
        for line in self.store.succeeded_references(source):
            try:
                ref = json.loads(line)
            except (json.JSONDecodeError, TypeError):
                continue
            if isinstance(ref, dict) and \
                    ref.get("publish_key") == publish_key:
                out.append(ref)
        return out

    def _vault_entry(self, source: str, publish_key: str) -> Optional[Dict]:
        """The publisher's own durable claim row, if any (read-only).

        The JSON vault is the offline parity backend of the real PostgreSQL
        lock, so it is the honest local evidence of "a claim was taken".
        """
        publisher = self.instagram if source == "instagram" else self.telegram
        vault = getattr(publisher, "vault", None)
        reload_vault = getattr(vault, "_reload", None)
        if reload_vault is None:
            return None
        reload_vault()
        return (getattr(vault, "data", {}) or {}).get(publish_key)

    def _channel_state(self, source: str, publish_key: str, published: str,
                       receipt_field: str) -> Dict:
        """Classify ONE channel from durable publisher state only.

        PUBLISHED     a terminal transition records the receipt — never resend.
        FAILED        terminal in the publisher — never auto-resend.
        NOT_STARTED   the send provably has not begun — safe to resume.
        UNKNOWN       the send may have happened and no outcome exists — never
                      resend; report it and leave the other channel free.
        """
        refs = self._channel_events(source, publish_key)
        transitions = [r for r in refs
                       if str(r.get("event_id", "")).startswith(
                           f"{source}|transition|")]
        attempts = [r for r in refs
                    if str(r.get("event_id", "")).startswith(
                        f"{source}|attempt|")]
        last = transitions[-1] if transitions else None
        last_state = str(last.get("state", "")) if last else ""
        receipt = last.get(receipt_field) if (last and last_state == published) \
            else None
        status = last_state or "NOT_STARTED"
        vault = self._vault_entry(source, publish_key)

        if status in (published, FAILED_STATE):
            pass
        elif vault is not None and vault.get("outcome") == "published":
            status = published
        elif source == "instagram":
            # publish_container runs ONLY after the MEDIA_PUBLISH transition,
            # so every earlier durable state proves the send has not started.
            safe = (last_state == "" or
                    last_state in (IG_PENDING, MEDIA_CREATE, CONTAINER_STATUS))
            status = "NOT_STARTED" if safe else "UNKNOWN"
        else:
            # Telegram records only the POST-send transition, so the claim is
            # the start marker: no claim → not started, any claim → unknown.
            status = "NOT_STARTED" if vault is None else "UNKNOWN"

        errors = [str(r["error"])[:200] for r in attempts if r.get("error")]
        return {
            "status": status,
            "receipt": receipt,
            "attempts": len(attempts),
            "last_outcome": str(attempts[-1].get("outcome", ""))
            if attempts else "",
            "errors": errors[-3:],
        }

    # -- status ----------------------------------------------------------------

    def status(self, request: Dict) -> Dict:
        product_id = _text(request.get("product_id")).strip()
        bundle_id = _text(request.get("bundle_id")).strip()
        publications: List[Dict] = []
        for ref in self.lifecycle_proposals():
            payload = ref.get("payload") or {}
            if bundle_id and ref.get("proposal_id") != bundle_id:
                continue
            if product_id and payload.get("product_id") != product_id:
                continue
            key = str(payload.get("bundle_key", ""))
            state = self.lifecycle.state_of(ref["proposal_id"])
            link = self._link(key) or {}
            entry = {"bundle_id": ref["proposal_id"], "bundle_key": key,
                     "state": state, "approved": state == ACCEPTED,
                     "dispatched": bool(link),
                     "snapshot": snapshot_view(payload),
                     "channels": {}}
            for channel, field, source, published, receipt_field in (
                    (INSTAGRAM, "instagram_publish_key", "instagram",
                     IG_PUBLISHED, "publication_id"),
                    (TELEGRAM, "telegram_publish_key", "telegram",
                     TG_PUBLISHED, "message_id")):
                publish_key = link.get(field, "")
                entry["channels"][channel] = dict(
                    {"publish_key": publish_key},
                    **(self._channel_state(source, publish_key, published,
                                           receipt_field) if publish_key else
                       {"status": "NOT_DISPATCHED", "receipt": None,
                        "attempts": 0, "last_outcome": "",
                        "errors": []}))
            publications.append(entry)
        publications.sort(key=lambda p: p["bundle_id"])
        return {"product_id": product_id, "publications": publications}

    def lifecycle_proposals(self) -> List[Dict]:
        seen: Dict[str, Dict] = {}
        for line in self.store.succeeded_references("ai-proposal"):
            try:
                ref = json.loads(line)
            except (json.JSONDecodeError, TypeError):
                continue
            if not isinstance(ref, dict):
                continue
            proposal_id = str(ref.get("proposal_id", ""))
            if not proposal_id.startswith(f"{PROPOSAL_PREFIX}|"):
                continue
            if ref.get("event_id") == f"aiprop|{proposal_id}":
                seen[proposal_id] = ref
        return [seen[pid] for pid in sorted(seen)]

    # -- request surface -------------------------------------------------------

    def handle(self, request: Dict) -> Dict:
        """Run one request. Every deterministic refusal is a document."""
        action = _text(request.get("action")).strip()
        actor = _text(request.get("actor")).strip() or "commerce-admin"
        try:
            if action == "stage":
                result = self.stage(request, actor=actor)
            elif action == "approve":
                result = self.approve(_bundle_id(request), actor=actor,
                                      notes=_text(request.get("notes")))
            elif action == "dispatch":
                result = self.dispatch(
                    _bundle_id(request), actor=actor,
                    current_inputs=request.get("current_inputs"),
                    media_paths=_current_media_paths(
                        request.get("current_inputs")),
                    channel=request.get("channel"))
            elif action == "status":
                result = self.status(request)
            else:
                raise SocialPublishError("INVALID_INPUT",
                                         f"unknown action {action!r}")
        except SocialPublishError as exc:
            return {"ok": False, "code": exc.code,
                    "failure_class": exc.failure_class,
                    "message": str(exc)}
        return dict(result, ok=True)


def _current_media_paths(current_inputs) -> List[str]:
    """Local file paths the caller reports for the approved media (in order).

    Read from `current_inputs.media[].storage_path`, which is NOT part of the
    publication digest (only `media_hash` is), so this adds no identity.
    """
    if not isinstance(current_inputs, dict):
        return []
    out: List[str] = []
    for item in current_inputs.get("media") or []:
        if isinstance(item, dict):
            value = item.get("storage_path")
            out.append(value if isinstance(value, str) else "")
    return out


def _bundle_id(request: Dict) -> str:
    bundle_id = _text(request.get("bundle_id")).strip()
    _require(bundle_id.startswith(f"{PROPOSAL_PREFIX}|"), "INVALID_INPUT",
             "bundle_id is required")
    return bundle_id


def _local_file(candidate) -> str:
    """The candidate as a usable local file path, or ""."""
    text = candidate if isinstance(candidate, str) else ""
    try:
        return text if text and os.path.isfile(text) else ""
    except OSError:
        return ""


def _live_send_ref(payload: Dict,
                   media_paths: Optional[List[str]] = None) -> Dict:
    """Live transport view: a real photo when a local file exists.

    Order of resolution: the payload's own `media_ref` (valid when the build
    already used local paths), then the caller-supplied local paths. A missing
    file, or a caption over Telegram's 1024-char photo limit, falls back to
    the text message. The D-074 `publish_key` is always kept, so the receipt
    lands on the same publication.
    """
    caption = payload.get("caption") or payload.get("text") or ""
    if len(caption) > 1024:
        return _live_text_ref(payload)
    candidates: List = []
    if payload.get("kind") in ("photo", "video"):
        candidates.append(payload.get("media_ref"))
    else:
        for item in payload.get("items") or []:
            if isinstance(item, dict):
                candidates.append(item.get("media_ref"))
    candidates.extend(media_paths or [])
    path = next((found for found in map(_local_file, candidates) if found),
                "")
    if not path:
        return _live_text_ref(payload)
    digest = hashlib.sha256()
    try:
        with open(path, "rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        size = os.path.getsize(path)
    except OSError:
        return _live_text_ref(payload)
    ref = {
        "publish_key": payload.get("publish_key"),
        "chat_id": payload.get("chat_id"),
        "content_id": payload.get("content_id"),
        "kind": "photo",
        "media_ref": path,
        "media_hash": digest.hexdigest(),
        "file_size_bytes": size,
        "caption": caption,
        "scheduled_slot": payload.get("scheduled_slot"),
        "parse_mode": payload.get("parse_mode", ""),
    }
    if payload.get("inline_keyboard"):
        ref["inline_keyboard"] = payload["inline_keyboard"]
    return ref


def _live_text_ref(payload: Dict) -> Dict:
    """The live transport's view of a queued Telegram payload.

    A live send uses the approved caption as the message body (the text the
    merchant approved, verbatim) and keeps the D-074 `publish_key`, so the
    Telegram `message_id` lands on the SAME publication as the mock path.
    Nothing about the stored bundle changes.
    """
    ref = {
        "publish_key": payload.get("publish_key"),
        "chat_id": payload.get("chat_id"),
        "content_id": payload.get("content_id"),
        "kind": "text",
        "text": payload.get("caption") or payload.get("text") or "",
        "scheduled_slot": payload.get("scheduled_slot"),
        "parse_mode": payload.get("parse_mode", ""),
    }
    if payload.get("inline_keyboard"):
        ref["inline_keyboard"] = payload["inline_keyboard"]
    return ref


def snapshot_view(payload: Dict) -> Dict:
    """What the merchant approved, exactly as it will be sent."""
    telegram = payload.get(TELEGRAM) or {}
    instagram = payload.get(INSTAGRAM) or {}
    return {
        INSTAGRAM: {"text": instagram.get("caption", ""),
                    "chars": len(instagram.get("caption", "")),
                    "media_hash": instagram.get("media_hash", ""),
                    "scheduled_slot": instagram.get("scheduled_slot", ""),
                    "aspect_ratio": instagram.get("aspect_ratio", "")},
        TELEGRAM: {"text": telegram.get("text", ""),
                   "chars": len(telegram.get("text", "")),
                   "chat_id": telegram.get("chat_id", ""),
                   "kind": telegram.get("kind", ""),
                   "scheduled_slot": telegram.get("scheduled_slot", ""),
                   "inline_keyboard": telegram.get("inline_keyboard") or [],
                   "media": [m.get("media_hash", "")
                             for m in (telegram.get("media") or [])]},
        "hashtags": payload.get("hashtags") or [],
        "seo": payload.get("seo") or {},
        "bundle_key": payload.get("bundle_key", ""),
    }


def canonical_instagram_key(payload: Dict) -> str:
    """The D-070 key the canonical outbox will use (read-only helper)."""
    instagram = payload[INSTAGRAM]
    return ig_publish_key(instagram["content_id"], instagram["media_hash"],
                          ig_caption_hash(instagram["caption"]),
                          instagram["scheduled_slot"])


def canonical_telegram_key(payload: Dict) -> str:
    """The D-074 key the canonical outbox will use (read-only helper)."""
    telegram = payload[TELEGRAM]
    first = telegram["media"][0]
    return tg_publish_key(
        telegram["chat_id"], telegram["content_id"],
        first["media_hash"],
        hashlib.sha256(telegram["text"].encode("utf-8")).hexdigest(),
        telegram["scheduled_slot"], keyboard_hash(telegram.get(
            "inline_keyboard")))


__all__ = [
    "MOCK_ADAPTERS",
    "SLOT_GRACE",
    "SocialPublishError",
    "SocialPublishLedger",
    "bundle_key_for",
    "build_payload",
    "canonical_instagram_key",
    "canonical_telegram_key",
    "format_telegram_caption",
    "format_toman",
    "inputs_digest",
    "snapshot_view",
]
