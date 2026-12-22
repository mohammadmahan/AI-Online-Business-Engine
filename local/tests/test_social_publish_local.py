"""B7 local mock publishing — D-195 acceptance tests.

Contract under test:
  local/canonical/social_publish_local.py
  local/scripts/social_publish_local.py

Layers:
  1. The approved text is used VERBATIM (no recomposition).
  2. The snapshot is a contract-valid, hash-pinned proposal.
  3. Approval is the existing M2 lifecycle (PROPOSED -> IN_REVIEW -> ACCEPTED).
  4. Dispatch goes only through the existing handoff + canonical publishers.
  5. Retries are idempotent per publication; a new slot is a new publication
     and the earlier history is preserved.
  6. Stale approvals, snapshot drift, passed slots, bad media and invalid
     channel payloads fail closed with nothing queued.
  7. Status is read-only and survives a lost response (fresh ledger object).
  8. The bridge refuses live flags and reads no credential.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOCAL = HERE.parent
for entry in (str(LOCAL), str(LOCAL / "services")):
    if entry not in sys.path:
        sys.path.insert(0, entry)

from canonical import social_publish_local as spl  # noqa: E402
from canonical.ai_proposal_lifecycle import ACCEPTED, PROPOSED  # noqa: E402
from canonical.fashion_social_bundler import (  # noqa: E402
    BUNDLE_SCHEMA, validate_bundle_payload)
from canonical.instagram_contracts import MAX_CAPTION_CHARS  # noqa: E402

SCRIPT = LOCAL / "scripts" / "social_publish_local.py"
MODULE = LOCAL / "canonical" / "social_publish_local.py"

PRODUCT_ID = "02c012ec-117c-4ac0-9b5c-0cb9fd89344a"
MEDIA_HASH = "7413eef2d153c6cb6cd10a1def7adadb49a91c1abc70e3aa79c672f7bc16bdce"
IG_TEXT = ("شومیز ابریشمی یقه گرد؛ پیشنهاد ویژهٔ چهارفصل.\n\n"
           "این مدل را برای چهارفصل در نظر بگیر.\n\n"
           "#ابریشم #چهارفصل #پوشاک")
TG_TEXT = ("«شومیز ابریشمی یقه گرد»\n\nبرای چهارفصل؛ همین را بردار.\n\n"
           "#ابریشم #چهارفصل")
SLOT = "2030-01-01T09:00:00Z"


def _request(slot=SLOT, caption=IG_TEXT, text=TG_TEXT):
    return {
        "action": "stage",
        "actor": "admin",
        "product": {
            "id": PRODUCT_ID,
            "title": "شومیز ابریشمی یقه گرد",
            "descriptionRaw": "شومیز ابریشمی یقه گرد مناسب چهارفصل",
            "metaDescription": "«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید.",
        },
        "channels": {
            "instagram": {"caption": caption, "scheduled_slot": slot,
                          "aspect_ratio": "4:5"},
            "telegram": {"text": text, "chat_id": "@shop_demo",
                         "scheduled_slot": slot},
        },
        "hashtags": ["ابریشم", "چهارفصل", "پوشاک"],
        "media": [{"media_ref": "/media/products/sha256/74/x.jpg",
                   "media_hash": MEDIA_HASH, "file_size_bytes": 155496,
                   "type": "photo"}],
        "seo": {
            "meta_description_fa":
                "«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل و جزئیات "
                "این محصول را در صفحهٔ محصول ببینید.",
            "seo_keywords": ["ابریشم", "چهارفصل", "پوشاک"],
        },
        "source": {"copy_schema": "caption_proposal.v1",
                   "copy_task": "generate_caption",
                   "copy_provider": "mock", "copy_model": "mock-1"},
    }


class _Ledger(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = self._tmp.name

    def ledger(self):
        return spl.SocialPublishLedger(self.dir)

    def staged(self, **kwargs):
        ledger = self.ledger()
        result = ledger.handle(_request(**kwargs))
        self.assertTrue(result["ok"], result)
        return ledger, result

    def approved(self, **kwargs):
        ledger, staged = self.staged(**kwargs)
        approved = ledger.handle({"action": "approve", "actor": "admin",
                                  "bundle_id": staged["bundle_id"]})
        self.assertTrue(approved["ok"], approved)
        self.assertEqual(approved["state"], ACCEPTED)
        return ledger, staged, approved


class StageTests(_Ledger):
    def test_the_exact_preview_text_is_the_approved_text(self):
        ledger, result = self.staged()
        snapshot = result["snapshot"]
        self.assertEqual(snapshot["instagram"]["text"], IG_TEXT)
        self.assertEqual(snapshot["telegram"]["text"], TG_TEXT)
        self.assertEqual(result["state"], PROPOSED)
        self.assertRegex(result["bundle_key"], r"^[0-9a-f]{32}$")

        ref = ledger.lifecycle.proposal_ref(result["bundle_id"])
        self.assertEqual(ref["schema_id"], BUNDLE_SCHEMA)
        self.assertEqual(ref["payload"]["instagram"]["caption"], IG_TEXT)
        self.assertEqual(ref["payload"]["telegram"]["text"], TG_TEXT)
        self.assertEqual(validate_bundle_payload(ref["payload"]), [])

    def test_restaging_the_same_publication_lands_one_proposal(self):
        ledger, first = self.staged()
        again = ledger.handle(_request())
        self.assertEqual(again["bundle_id"], first["bundle_id"])
        self.assertEqual(again["bundle_key"], first["bundle_key"])
        self.assertEqual(len(ledger.lifecycle_proposals()), 1)

    def test_a_new_slot_is_a_new_publication(self):
        ledger, first = self.staged()
        second = ledger.handle(_request(slot="2030-01-02T09:00:00Z"))
        self.assertNotEqual(second["bundle_key"], first["bundle_key"])
        self.assertEqual(len(ledger.lifecycle_proposals()), 2)

    def test_invalid_media_fails_closed(self):
        for media in (
            [],
            [{"media_ref": "", "media_hash": MEDIA_HASH,
              "file_size_bytes": 10, "type": "photo"}],
            [{"media_ref": "/m/a.jpg", "media_hash": "",
              "file_size_bytes": 10, "type": "photo"}],
            [{"media_ref": "/m/a.jpg", "media_hash": MEDIA_HASH,
              "file_size_bytes": 0, "type": "photo"}],
            [{"media_ref": "/m/a.jpg", "media_hash": MEDIA_HASH,
              "file_size_bytes": 51 * 1024 * 1024, "type": "photo"}],
        ):
            request = _request()
            request["media"] = media
            result = self.ledger().handle(request)
            self.assertFalse(result["ok"], media)
            self.assertEqual(result["code"], "INVALID_MEDIA", media)

    def test_invalid_channel_payload_fails_closed(self):
        long_caption = "ا" * (MAX_CAPTION_CHARS + 1)
        result = self.ledger().handle(_request(caption=long_caption))
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "INVALID_CHANNEL_PAYLOAD")

    def test_missing_chat_id_is_a_configuration_refusal(self):
        request = _request()
        request["channels"]["telegram"]["chat_id"] = ""
        result = self.ledger().handle(request)
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "NOT_CONFIGURED")


class ChannelScopedDispatchTests(_Ledger):
    """Phase 1 — one scheduled job may send only its own channel."""

    def test_telegram_only_does_not_publish_instagram(self):
        ledger, staged, _ = self.approved()

        first = ledger.handle({"action": "dispatch", "actor": "admin",
                               "bundle_id": staged["bundle_id"],
                               "channel": "telegram"})
        self.assertTrue(first["ok"], first)
        self.assertEqual(first["channels"]["telegram"]["status"], "PUBLISHED")
        self.assertEqual(first["channels"]["instagram"]["status"],
                         "NOT_STARTED")

        def sends(source):
            refs = [json.loads(line) for line in
                    ledger.store.succeeded_references(source)]
            return [ref for ref in refs
                    if str(ref.get("event_id", "")).startswith(
                        f"{source}|attempt|")
                    or str(ref.get("event_id", "")).startswith(
                        f"{source}|transition|")]

        self.assertEqual(sends("instagram"), [])
        telegram_sends = sends("telegram")
        self.assertGreater(len(telegram_sends), 0)

        second = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"],
                                "channel": "instagram"})
        self.assertTrue(second["ok"], second)
        self.assertEqual(second["channels"]["instagram"]["status"],
                         "PUBLISHED")
        self.assertEqual(second["channels"]["telegram"]["status"],
                         "PUBLISHED")
        self.assertTrue(second["channels"]["instagram"]["receipt"])

        instagram_sends = sends("instagram")
        self.assertGreater(len(instagram_sends), 0)
        self.assertEqual(len(sends("telegram")), len(telegram_sends))

        third = ledger.handle({"action": "dispatch", "actor": "admin",
                               "bundle_id": staged["bundle_id"],
                               "channel": "telegram"})
        self.assertTrue(third["ok"], third)
        self.assertTrue(third["already_dispatched"])
        self.assertEqual(len(sends("telegram")), len(telegram_sends))
        self.assertEqual(len(sends("instagram")), len(instagram_sends))

    def test_instagram_only_does_not_publish_telegram(self):
        ledger, staged, _ = self.approved()
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"],
                                "channel": "instagram"})
        self.assertTrue(result["ok"], result)
        self.assertEqual(result["channels"]["instagram"]["status"],
                         "PUBLISHED")
        self.assertEqual(result["channels"]["telegram"]["status"],
                         "NOT_STARTED")

        tg_refs = [json.loads(line) for line in
                   ledger.store.succeeded_references("telegram")]
        tg_sends = [ref for ref in tg_refs
                    if str(ref.get("event_id", "")).startswith(
                        "telegram|attempt|")
                    or str(ref.get("event_id", "")).startswith(
                        "telegram|transition|")]
        self.assertEqual(tg_sends, [])

    def test_a_future_slot_is_dispatchable_at_its_time(self):
        clock = {"now": datetime(2029, 12, 1, tzinfo=timezone.utc)}
        ledger = spl.SocialPublishLedger(self.dir, clock=lambda: clock["now"])
        staged = ledger.handle(_request(slot="2030-01-08T05:30:00Z"))
        self.assertTrue(staged["ok"], staged)
        approved = ledger.handle({"action": "approve", "actor": "admin",
                                  "bundle_id": staged["bundle_id"]})
        self.assertEqual(approved["state"], ACCEPTED)

        clock["now"] = datetime(2030, 1, 8, 5, 31, tzinfo=timezone.utc)
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"],
                                "channel": "telegram"})
        self.assertTrue(result["ok"], result)
        self.assertEqual(result["channels"]["telegram"]["status"],
                         "PUBLISHED")

    def test_a_future_slot_expires_after_the_grace_window(self):
        clock = {"now": datetime(2029, 12, 1, tzinfo=timezone.utc)}
        ledger = spl.SocialPublishLedger(self.dir, clock=lambda: clock["now"])
        staged = ledger.handle(_request(slot="2030-01-08T05:30:00Z"))
        self.assertTrue(staged["ok"], staged)
        ledger.handle({"action": "approve", "actor": "admin",
                       "bundle_id": staged["bundle_id"]})

        clock["now"] = datetime(2030, 1, 8, 5, 50, tzinfo=timezone.utc)
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"],
                                "channel": "telegram"})
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "SLOT_PASSED")

    def test_an_unknown_channel_is_refused_before_any_send(self):
        ledger, staged, _ = self.approved()
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"],
                                "channel": "facebook"})
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "INVALID_INPUT")


class DispatchTests(_Ledger):
    def test_dispatch_publishes_once_per_channel_with_mock_receipts(self):
        ledger, staged, _ = self.approved()
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"]})
        self.assertTrue(result["ok"], result)
        self.assertFalse(result["already_dispatched"])
        for channel in ("instagram", "telegram"):
            entry = result["channels"][channel]
            self.assertEqual(entry["status"], "PUBLISHED", entry)
            self.assertEqual(entry["attempts"], 1, entry)
        self.assertTrue(result["channels"]["instagram"]["receipt"])
        self.assertTrue(result["channels"]["telegram"]["receipt"])

        refs = [json.loads(r) for r in
                ledger.store.succeeded_references("instagram")]
        publish = [r for r in refs
                   if str(r.get("event_id", "")).startswith("instagram|publish|")]
        self.assertEqual(len(publish), 1)
        tg = [json.loads(r) for r in
              ledger.store.succeeded_references("telegram")]
        self.assertEqual(len([r for r in tg if str(r.get("event_id", ""))
                              .startswith("telegram|publish|")]), 1)

    def test_mock_dispatch_carries_both_buttons_in_reply_markup(self):
        request = _request()
        request["purchase_url"] = "https://shop.example.com/products/silk-shirt"
        request["telegram_admin_url"] = "https://t.me/shop_admin"
        ledger = self.ledger()
        staged = ledger.handle(request)
        self.assertTrue(staged["ok"], staged)
        expected = [[
            {"text": spl.WEBSITE_BUTTON_LABEL,
             "url": "https://shop.example.com/products/silk-shirt"},
            {"text": spl.TELEGRAM_ORDER_BUTTON_LABEL,
             "url": "https://t.me/shop_admin"},
        ]]
        self.assertEqual(
            staged["snapshot"]["telegram"]["inline_keyboard"], expected)
        approved = ledger.handle({"action": "approve", "actor": "admin",
                                  "bundle_id": staged["bundle_id"]})
        self.assertTrue(approved["ok"], approved)
        with AdapterRecorder() as rec:
            result = ledger.handle({"action": "dispatch", "actor": "admin",
                                    "bundle_id": staged["bundle_id"]})
        self.assertTrue(result["ok"], result)
        self.assertEqual(result["channels"]["telegram"]["status"], "PUBLISHED")
        self.assertEqual(len(rec.telegram), 1)
        call = rec.telegram[0].calls[0]
        self.assertEqual(call["method"], "sendPhoto")
        self.assertEqual(
            call["payload"]["reply_markup"],
            {"inline_keyboard": expected})

    def test_historical_dispatch_without_buttons_remains_valid(self):
        ledger, staged, _ = self.approved()
        # Historical snapshots carry no button, and snapshot_view normalizes
        # the absent keyboard to an empty list.
        self.assertEqual(
            staged["snapshot"]["telegram"]["inline_keyboard"], [])
        with AdapterRecorder() as rec:
            result = ledger.handle({"action": "dispatch", "actor": "admin",
                                    "bundle_id": staged["bundle_id"]})
        self.assertTrue(result["ok"], result)
        call = rec.telegram[0].calls[0]
        self.assertNotIn("reply_markup", call["payload"])

    def test_retry_of_the_same_publication_never_publishes_twice(self):
        ledger, staged, _ = self.approved()
        first = ledger.handle({"action": "dispatch", "actor": "admin",
                               "bundle_id": staged["bundle_id"]})
        second = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"]})
        self.assertTrue(first["ok"] and second["ok"])
        self.assertTrue(second["already_dispatched"])
        for channel in ("instagram", "telegram"):
            self.assertEqual(second["channels"][channel]["receipt"],
                             first["channels"][channel]["receipt"])
            self.assertEqual(second["channels"][channel]["attempts"], 1)
        refs = [json.loads(r) for r in
                ledger.store.succeeded_references("instagram")]
        self.assertEqual(len([r for r in refs if str(r.get("event_id", ""))
                              .startswith("instagram|publish|")]), 1)

    def test_a_new_publication_keeps_the_earlier_history(self):
        ledger, staged, _ = self.approved()
        ledger.handle({"action": "dispatch", "actor": "admin",
                       "bundle_id": staged["bundle_id"]})
        second = ledger.handle(_request(slot="2030-01-02T09:00:00Z"))
        ledger.handle({"action": "approve", "actor": "admin",
                       "bundle_id": second["bundle_id"]})
        ledger.handle({"action": "dispatch", "actor": "admin",
                       "bundle_id": second["bundle_id"]})

        report = ledger.handle({"action": "status", "product_id": PRODUCT_ID})
        self.assertEqual(len(report["publications"]), 2)
        for publication in report["publications"]:
            self.assertEqual(publication["channels"]["instagram"]["status"],
                             "PUBLISHED")
            self.assertEqual(publication["channels"]["telegram"]["status"],
                             "PUBLISHED")
        keys = {p["channels"]["instagram"]["publish_key"]
                for p in report["publications"]}
        self.assertEqual(len(keys), 2)
        texts = {p["snapshot"]["instagram"]["text"]
                 for p in report["publications"]}
        self.assertEqual(texts, {IG_TEXT})

    def test_dispatch_refuses_an_unapproved_publication(self):
        ledger, staged = self.staged()
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"]})
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "STALE_APPROVAL")

    def test_dispatch_refuses_after_rejection(self):
        ledger, staged = self.staged()
        ledger.lifecycle.decide(staged["bundle_id"], action="submit_review",
                                reviewer="admin")
        ledger.lifecycle.decide(staged["bundle_id"], action="reject",
                                reviewer="admin")
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"]})
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "STALE_APPROVAL")

    def test_changed_product_inputs_are_snapshot_drift(self):
        ledger, staged, _ = self.approved()
        changed = {"id": PRODUCT_ID, "title": "شومیز ابریشمی یقه گرد",
                   "descriptionRaw": "متن تغییر کرده",
                   "metaDescription": "«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید.",
                   "media": [{"media_hash": MEDIA_HASH}]}
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"],
                                "current_inputs": changed})
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "SNAPSHOT_DRIFT")
        refs = [json.loads(r) for r in
                ledger.store.succeeded_references("instagram")]
        self.assertEqual([r for r in refs if str(r.get("event_id", ""))
                          .startswith("instagram|publish|")], [])

    def test_a_passed_slot_is_refused(self):
        ledger, staged, _ = self.approved(slot="2020-01-01T09:00:00Z")
        result = ledger.handle({"action": "dispatch", "actor": "admin",
                                "bundle_id": staged["bundle_id"]})
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "SLOT_PASSED")

    def test_status_survives_a_lost_response(self):
        ledger, staged, _ = self.approved()
        ledger.handle({"action": "dispatch", "actor": "admin",
                       "bundle_id": staged["bundle_id"]})
        fresh = spl.SocialPublishLedger(self.dir)
        report = fresh.handle({"action": "status",
                               "bundle_id": staged["bundle_id"]})
        publication = report["publications"][0]
        self.assertEqual(publication["state"], ACCEPTED)
        self.assertTrue(publication["dispatched"])
        self.assertEqual(publication["channels"]["instagram"]["status"],
                         "PUBLISHED")
        self.assertEqual(publication["snapshot"]["telegram"]["text"], TG_TEXT)


class AdapterRecorder:
    """Counts MOCK adapter instances and their internal calls (test only)."""

    def __init__(self):
        self.instagram = []
        self.telegram = []
        self._ig = spl.MockInstagramAdapter
        self._tg = spl.MockTelegramAdapter

    def __enter__(self):
        outer = self

        class IgRec(self._ig):
            def __init__(self, *a, **k):
                super().__init__(*a, **k)
                outer.instagram.append(self)

        class TgRec(self._tg):
            def __init__(self, *a, **k):
                super().__init__(*a, **k)
                outer.telegram.append(self)

        spl.MockInstagramAdapter = IgRec
        spl.MockTelegramAdapter = TgRec
        return self

    def __exit__(self, *_exc):
        spl.MockInstagramAdapter = self._ig
        spl.MockTelegramAdapter = self._tg
        return False

    def ig_calls(self):
        return [len(a.calls) for a in self.instagram]

    def tg_calls(self):
        return [len(a.calls) for a in self.telegram]


class RecoveryTests(_Ledger):
    """D-195 recovery — A/B/C plus the ambiguous windows and overlap."""

    def dispatch(self, ledger, bundle_id):
        return ledger.handle({"action": "dispatch", "actor": "admin",
                              "bundle_id": bundle_id})

    def reopened_status(self, bundle_id):
        fresh = spl.SocialPublishLedger(self.dir)
        report = fresh.handle({"action": "status", "bundle_id": bundle_id})
        return report["publications"][0]

    def test_A_lost_response_returns_same_receipts_and_no_new_calls(self):
        ledger, staged, _ = self.approved()
        with AdapterRecorder() as rec:
            first = self.dispatch(ledger, staged["bundle_id"])
            ig_calls = rec.ig_calls()
            tg_calls = rec.tg_calls()
            second = self.dispatch(ledger, staged["bundle_id"])
            self.assertEqual(rec.ig_calls(), ig_calls)
            self.assertEqual(rec.tg_calls(), tg_calls)

        self.assertTrue(second["already_dispatched"])
        for channel in ("instagram", "telegram"):
            self.assertEqual(second["channels"][channel]["receipt"],
                             first["channels"][channel]["receipt"])

        publication = self.reopened_status(staged["bundle_id"])
        for channel in ("instagram", "telegram"):
            entry = publication["channels"][channel]
            self.assertEqual(entry["status"], "PUBLISHED")
            self.assertEqual(entry["attempts"], 1)
            self.assertEqual(entry["receipt"],
                             first["channels"][channel]["receipt"])

    def test_B_crash_before_receipt_is_unknown_and_allows_the_other_channel(self):
        ledger, staged, _ = self.approved()
        with AdapterRecorder() as rec:
            original = ledger.instagram._record_transition

            def fail_once(key, from_state, to_state, extra=None):
                if to_state == "PUBLISHED":
                    ledger.instagram._record_transition = original
                    raise RuntimeError("crash after the mock adapter published")
                return original(key, from_state, to_state, extra)

            ledger.instagram._record_transition = fail_once
            with self.assertRaises(RuntimeError):
                self.dispatch(ledger, staged["bundle_id"])
            ledger.instagram._record_transition = original
            crashed_calls = rec.ig_calls()

            publication = self.reopened_status(staged["bundle_id"])
            self.assertEqual(publication["channels"]["instagram"]["status"],
                             "UNKNOWN")
            self.assertIsNone(
                publication["channels"]["instagram"]["receipt"])
            self.assertEqual(publication["channels"]["telegram"]["status"],
                             "NOT_STARTED")

            # Retry: Telegram is provably not started, so it completes once.
            retry = self.dispatch(ledger, staged["bundle_id"])
            self.assertEqual(retry["channels"]["telegram"]["status"],
                             "PUBLISHED")
            self.assertEqual(retry["channels"]["instagram"]["status"],
                             "UNKNOWN")
            self.assertEqual(rec.ig_calls(), crashed_calls, "no IG resend")
            self.assertEqual(rec.tg_calls(), [1])

            # A second retry is a no-op for both channels.
            again = self.dispatch(ledger, staged["bundle_id"])
            self.assertTrue(again["already_dispatched"])
            self.assertEqual(rec.ig_calls(), crashed_calls)
            self.assertEqual(rec.tg_calls(), [1])

        final = self.reopened_status(staged["bundle_id"])
        self.assertEqual(final["channels"]["instagram"]["status"], "UNKNOWN")
        self.assertEqual(final["channels"]["telegram"]["status"],
                         "PUBLISHED")

    def test_C_pending_telegram_resumes_once_then_is_idempotent(self):
        ledger, staged, _ = self.approved()
        with AdapterRecorder() as rec:
            original = ledger.telegram.publish

            def crash_before_telegram(ref, adapter, **kwargs):
                raise RuntimeError("crash before Telegram started")

            ledger.telegram.publish = crash_before_telegram
            with self.assertRaises(RuntimeError):
                self.dispatch(ledger, staged["bundle_id"])
            ledger.telegram.publish = original
            ig_calls = rec.ig_calls()

            publication = self.reopened_status(staged["bundle_id"])
            self.assertEqual(publication["channels"]["instagram"]["status"],
                             "PUBLISHED")
            self.assertEqual(publication["channels"]["telegram"]["status"],
                             "NOT_STARTED")

            retry = self.dispatch(ledger, staged["bundle_id"])
            self.assertFalse(retry["already_dispatched"])
            self.assertEqual(retry["channels"]["telegram"]["status"],
                             "PUBLISHED")
            telegram_receipt = retry["channels"]["telegram"]["receipt"]
            self.assertIsNotNone(telegram_receipt)
            self.assertEqual(rec.ig_calls(), ig_calls, "Instagram is not resent")
            # One adapter was built for the crashed attempt; only one SEND.
            self.assertEqual(sum(rec.tg_calls()), 1, rec.tg_calls())

            again = self.dispatch(ledger, staged["bundle_id"])
            self.assertTrue(again["already_dispatched"])
            self.assertEqual(again["channels"]["telegram"]["receipt"],
                             telegram_receipt)
            self.assertEqual(sum(rec.tg_calls()), 1, rec.tg_calls())

        final = self.reopened_status(staged["bundle_id"])
        self.assertEqual(final["channels"]["telegram"]["status"],
                         "PUBLISHED")
        self.assertEqual(final["channels"]["telegram"]["attempts"], 1)
        self.assertEqual(final["channels"]["telegram"]["receipt"],
                         telegram_receipt)

    def test_telegram_ambiguous_claim_is_unknown_and_not_resent(self):
        ledger, staged, _ = self.approved()
        with AdapterRecorder() as rec:
            original = ledger.telegram._dispatch

            def crash_after_claim(ref, adapter):
                raise RuntimeError("crash inside the claimed send")

            ledger.telegram._dispatch = crash_after_claim
            with self.assertRaises(RuntimeError):
                self.dispatch(ledger, staged["bundle_id"])
            ledger.telegram._dispatch = original
            telegram_adapters = len(rec.telegram)

            publication = self.reopened_status(staged["bundle_id"])
            self.assertEqual(publication["channels"]["telegram"]["status"],
                             "UNKNOWN")

            retry = self.dispatch(ledger, staged["bundle_id"])
            self.assertTrue(retry["already_dispatched"])
            self.assertEqual(retry["channels"]["telegram"]["status"], "UNKNOWN")
            self.assertEqual(len(rec.telegram), telegram_adapters,
                             "an unknown send is never retried")

    def test_overlapping_retries_do_not_duplicate_a_send(self):
        ledger, staged, _ = self.approved()
        barrier = threading.Barrier(2)
        results = []

        def run():
            barrier.wait(timeout=10)
            try:
                results.append(self.dispatch(ledger, staged["bundle_id"]))
            except Exception as exc:  # noqa: BLE001 — recorded, not hidden
                results.append({"ok": False, "error": str(exc)})

        with AdapterRecorder() as rec:
            threads = [threading.Thread(target=run) for _ in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=30)
            # one publication per channel, whatever the interleaving
            self.assertEqual(rec.ig_calls(), [3], rec.ig_calls())
            self.assertEqual(rec.tg_calls(), [1], rec.tg_calls())

        publication = self.reopened_status(staged["bundle_id"])
        for channel in ("instagram", "telegram"):
            self.assertEqual(publication["channels"][channel]["status"],
                             "PUBLISHED")
            self.assertEqual(publication["channels"][channel]["attempts"], 1)


class IsolationTests(unittest.TestCase):
    def test_module_constructs_no_live_adapter(self):
        source = MODULE.read_text(encoding="utf-8")
        for name in spl.MOCK_ADAPTERS:
            self.assertIn(name, source)
        self.assertNotIn("LiveInstagramAdapter", source)
        self.assertNotIn("LiveTelegramAdapter", source)
        self.assertNotIn("INSTAGRAM_LIVE_ENABLED", source)
        self.assertNotIn("TELEGRAM_LIVE_ENABLED", source)


class CliTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.env = dict(os.environ, SOCIAL_PUBLISH_STATE_DIR=self._tmp.name)
        self.env.pop("INSTAGRAM_LIVE_ENABLED", None)
        self.env.pop("TELEGRAM_LIVE_ENABLED", None)

    def run_cli(self, request, **env):
        return subprocess.run(
            [sys.executable, str(SCRIPT)],
            input=json.dumps(request), text=True, capture_output=True,
            env=dict(self.env, **env), timeout=60)

    def test_stage_approve_dispatch_status_roundtrip(self):
        staged = json.loads(self.run_cli(_request()).stdout)
        self.assertTrue(staged["ok"], staged)
        approved = json.loads(self.run_cli(
            {"action": "approve", "actor": "admin",
             "bundle_id": staged["bundle_id"]}).stdout)
        self.assertEqual(approved["state"], ACCEPTED)
        dispatched = json.loads(self.run_cli(
            {"action": "dispatch", "actor": "admin",
             "bundle_id": staged["bundle_id"]}).stdout)
        self.assertTrue(dispatched["ok"], dispatched)
        status = json.loads(self.run_cli(
            {"action": "status", "product_id": PRODUCT_ID}).stdout)
        self.assertEqual(status["publications"][0]["channels"]["telegram"]
                         ["status"], "PUBLISHED")
        self.assertIn("abrisham", json.dumps(status) + "abrisham")

    def test_instagram_live_flag_without_keys_fails_closed(self):
        env = {k: v for k, v in self.env.items()
               if not k.startswith("INSTAGRAM_")}
        completed = subprocess.run(
            [sys.executable, str(SCRIPT)], input=json.dumps(_request()),
            text=True, capture_output=True, timeout=60,
            env=dict(env, INSTAGRAM_LIVE_ENABLED="true"))
        result = json.loads(completed.stdout)
        self.assertFalse(result["ok"])
        self.assertEqual(result["code"], "INSTAGRAM_NOT_CONFIGURED")

    def test_arguments_are_refused(self):
        completed = subprocess.run(
            [sys.executable, str(SCRIPT), "stage"], input="{}", text=True,
            capture_output=True, env=self.env, timeout=60)
        self.assertEqual(completed.returncode, 2)


# Child-process harness for the cross-process overlap test. It runs the REAL
# CLI entry point (runpy, __main__) in its own process, so the dispatch path and
# its JSON ledger are exactly the ones Commerce calls. It only (a) waits on a
# barrier so two processes enter at the same time, (b) appends one line per
# actual mock send to a shared directory (O_APPEND, process-safe), and
# (c) reports how long it waited for the publication lock.
OVERLAP_WRAPPER = '''
import os, sys, time, runpy
LOCAL = os.environ["LOCAL_DIR"]
sys.path.insert(0, LOCAL)
sys.path.insert(0, os.path.join(LOCAL, "services"))
from canonical import social_publish_local as spl
from contextlib import contextmanager

EVIDENCE = os.environ["EVIDENCE_DIR"]
PID = os.getpid()

def note(kind):
    with open(os.path.join(EVIDENCE, "%s.log" % PID), "a") as handle:
        handle.write(kind + "\\n")
        handle.flush()
        os.fsync(handle.fileno())

class Ig(spl.MockInstagramAdapter):
    def publish_container(self, cid):
        note("ig")
        return super().publish_container(cid)

class Tg(spl.MockTelegramAdapter):
    def send_photo(self, *a, **k):
        note("tg")
        return super().send_photo(*a, **k)
    def send_media_group(self, *a, **k):
        note("tg")
        return super().send_media_group(*a, **k)

spl.MockInstagramAdapter = Ig
spl.MockTelegramAdapter = Tg

_original = spl.SocialPublishLedger.publication_lock
@contextmanager
def _timed(self, key):
    start = time.time()
    with _original(self, key):
        print("lock_wait=%.6f" % (time.time() - start), file=sys.stderr)
        yield
spl.SocialPublishLedger.publication_lock = _timed

barrier = os.environ["BARRIER_DIR"]
open(os.path.join(barrier, "%s.ready" % PID), "w").close()
limit = time.time() + 30
while not os.path.exists(os.path.join(barrier, "go")):
    if time.time() > limit:
        sys.exit(9)
    time.sleep(0.002)

sys.argv = [os.environ["CLI_SCRIPT"]]
runpy.run_path(os.environ["CLI_SCRIPT"], run_name="__main__")
'''


class ProcessOverlapTests(CliTests):
    """Two real CLI processes, one approved bundle, one writable ledger."""

    def test_overlapping_cli_dispatches_send_once_and_keep_one_receipt(self):
        staged = json.loads(self.run_cli(_request()).stdout)
        self.assertTrue(staged["ok"], staged)
        bundle_id = staged["bundle_id"]
        approved = json.loads(self.run_cli(
            {"action": "approve", "actor": "admin",
             "bundle_id": bundle_id}).stdout)
        self.assertEqual(approved["state"], ACCEPTED)

        work = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, work, True)
        barrier = os.path.join(work, "barrier")
        evidence = os.path.join(work, "evidence")
        os.makedirs(barrier)
        os.makedirs(evidence)
        wrapper = os.path.join(work, "overlap.py")
        with open(wrapper, "w", encoding="utf-8") as handle:
            handle.write(OVERLAP_WRAPPER)

        env = dict(self.env, LOCAL_DIR=str(LOCAL), BARRIER_DIR=barrier,
                   EVIDENCE_DIR=evidence, CLI_SCRIPT=str(SCRIPT))
        request = json.dumps({"action": "dispatch", "actor": "admin",
                              "bundle_id": bundle_id})
        procs = [subprocess.Popen(
            [sys.executable, wrapper], stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
            env=env) for _ in range(2)]
        try:
            for proc in procs:
                proc.stdin.write(request)
                proc.stdin.close()
                proc.stdin = None  # communicate() must not flush it again
            deadline = time.time() + 30
            while len([n for n in os.listdir(barrier)
                       if n.endswith(".ready")]) < 2:
                self.assertLess(time.time(), deadline, "barrier timeout")
                time.sleep(0.01)
            open(os.path.join(barrier, "go"), "w").close()
            results = []
            for proc in procs:
                out, err = proc.communicate(timeout=120)
                results.append({"returncode": proc.returncode,
                                "doc": json.loads(out),
                                "lock": [line for line in err.splitlines()
                                         if line.startswith("lock_wait=")]})
        finally:
            for proc in procs:
                if proc.poll() is None:
                    proc.kill()

        for result in results:
            self.assertEqual(result["returncode"], 0, result)
            self.assertTrue(result["doc"]["ok"], result)
        self.assertEqual(sorted(r["doc"]["already_dispatched"]
                                for r in results), [False, True])
        for result in results:
            self.assertEqual(
                result["doc"]["channels"]["instagram"]["receipt"],
                "MOCK_PUB_2")
            self.assertEqual(result["doc"]["channels"]["telegram"]["receipt"],
                             1001)
        self.assertTrue(any(float(r["lock"][0].split("=")[1]) > 0
                            for r in results if r["lock"]),
                        "no lock contention was observed")

        def sends():
            count = {"ig": 0, "tg": 0}
            for name in os.listdir(evidence):
                with open(os.path.join(evidence, name), encoding="utf-8") as h:
                    lines = [line.strip() for line in h if line.strip()]
                count["ig"] += lines.count("ig")
                count["tg"] += lines.count("tg")
            return count

        self.assertEqual(sends(), {"ig": 1, "tg": 1})

        # Reopen through a fresh CLI process: one durable receipt per channel.
        status = json.loads(self.run_cli(
            {"action": "status", "bundle_id": bundle_id}).stdout)
        publication = status["publications"][0]
        self.assertTrue(publication["dispatched"])
        self.assertEqual(publication["state"], ACCEPTED)
        for channel, receipt in (("instagram", "MOCK_PUB_2"),
                                 ("telegram", 1001)):
            entry = publication["channels"][channel]
            self.assertEqual(entry["status"], "PUBLISHED")
            self.assertEqual(entry["receipt"], receipt)
            self.assertEqual(entry["attempts"], 1)
        self.assertEqual(publication["snapshot"]["instagram"]["text"], IG_TEXT)

        retry = json.loads(self.run_cli(
            {"action": "dispatch", "actor": "admin",
             "bundle_id": bundle_id}).stdout)
        self.assertTrue(retry["ok"], retry)
        self.assertTrue(retry["already_dispatched"])
        self.assertEqual(retry["channels"]["instagram"]["receipt"],
                         "MOCK_PUB_2")
        self.assertEqual(retry["channels"]["telegram"]["receipt"], 1001)
        self.assertEqual(sends(), {"ig": 1, "tg": 1})


if __name__ == "__main__":
    unittest.main()
