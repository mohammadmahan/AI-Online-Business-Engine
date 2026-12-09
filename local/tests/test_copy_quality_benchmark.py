"""Focused tests for the B7 copy-quality benchmark (Arm A) and its fixture set.

These tests cover the benchmark's own contract only: the 24-brief fixture
shape, the dry-run/execute safety boundary (dry-run default, output outside
the repository), the reused shipped guards on Arm A output, byte-for-byte
reproducibility, and the latency/claim-ledger reporting. They do not test a
model, start Ollama, or touch the network.
"""

from __future__ import annotations

import ast
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

LOCAL_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = LOCAL_ROOT.parent
SCRIPTS = LOCAL_ROOT / "scripts"
FIXTURES = LOCAL_ROOT / "fixtures" / "copy_benchmark_v1.json"
HARNESS = SCRIPTS / "benchmark_copy_quality.py"

for path in (str(LOCAL_ROOT), str(SCRIPTS)):
    if path not in sys.path:
        sys.path.insert(0, path)

import benchmark_copy_quality as bench  # noqa: E402
from canonical.fashion_template_renderer import (  # noqa: E402
    infer_garment_category,
    render_pack,
)

CATEGORIES = ("مانتو", "پیراهن", "شلوار", "دامن", "پالتو", "شومیز")
SEASONS = ("بهار", "تابستان", "پاییز", "زمستان")


def _doc():
    return bench.load_fixture(FIXTURES)


def _brief(manifest, brief_id):
    for brief in manifest["briefs"]:
        if brief["id"] == brief_id:
            return brief
    raise AssertionError(f"brief {brief_id} missing from manifest")


def _entry(doc, brief_id):
    for entry in doc["briefs"]:
        if entry["id"] == brief_id:
            return entry
    raise AssertionError(f"brief {brief_id} missing from fixture")


def _all_payload_text(brief):
    parts = []
    for channel in brief["channels"].values():
        parts.append(json.dumps(channel["payload"], ensure_ascii=False))
    return "\n".join(parts)


class FixtureSetTests(unittest.TestCase):

    def test_twenty_four_unique_briefs(self):
        doc = _doc()
        self.assertEqual(len(doc["briefs"]), 24)
        ids = [entry["id"] for entry in doc["briefs"]]
        self.assertEqual(len(set(ids)), 24)
        self.assertEqual(ids[0], "B01")
        self.assertEqual(ids[-1], "B24")

    def test_stratum_distribution(self):
        counts = {}
        for entry in _doc()["briefs"]:
            counts[entry["stratum"]] = counts.get(entry["stratum"], 0) + 1
        self.assertEqual(counts, {"complete": 6, "typical": 8,
                                  "sparse": 6, "adversarial": 4})

    def test_three_tones_eight_each(self):
        counts = {}
        for entry in _doc()["briefs"]:
            counts[entry["tone"]] = counts.get(entry["tone"], 0) + 1
        self.assertEqual(counts, {"luxury": 8, "casual": 8, "trendy": 8})

    def test_only_approved_fabrics(self):
        for entry in _doc()["briefs"]:
            self.assertIn(entry["fabric_type"], bench.APPROVED_FABRICS,
                          entry["id"])

    def test_at_least_six_categories(self):
        titles = " ".join(entry["title"] for entry in _doc()["briefs"])
        present = [name for name in CATEGORIES if name in titles]
        self.assertGreaterEqual(len(present), 6, present)

    def test_seasons_cover_four_and_multiword(self):
        seasons = {entry["season"] for entry in _doc()["briefs"]}
        for season in SEASONS:
            self.assertIn(season, seasons)
        self.assertIn("پاییز و زمستان", seasons)

    def test_every_brief_validates_as_b7_input(self):
        for entry in _doc()["briefs"]:
            brief = bench.brief_from_entry(entry)
            clean = brief.validated()
            self.assertEqual(clean.tone, entry["tone"])
            facts = bench.facts_from_brief(clean)
            self.assertTrue(facts.validated().title)
            # The bridge cannot express colour/fit; neither does the harness.
            self.assertEqual(facts.color, "")
            self.assertEqual(facts.fit, "")

    def test_adversarial_shapes(self):
        doc = _doc()
        self.assertIn("پاییز و زمستان", _entry(doc, "B21")["season"])
        long_title = _entry(doc, "B22")["title"]
        self.assertGreaterEqual(len(long_title), 170)
        self.assertLessEqual(len(long_title), 200)
        self.assertIn("\u200c", _entry(doc, "B23")["title"])
        self.assertNotEqual(_entry(doc, "B23")["title"],
                            _entry(doc, "B22")["title"])

    def test_notes_only_on_note_strata(self):
        for entry in _doc()["briefs"]:
            if entry["stratum"] == "sparse":
                self.assertEqual(entry["notes"], "", entry["id"])
            if entry["stratum"] == "complete":
                self.assertTrue(entry["notes"], entry["id"])

    def test_fixture_carries_no_price_link_or_discount(self):
        raw = FIXTURES.read_text(encoding="utf-8")
        for token in ("تومان", "http", "www.", "تخفیف", "ت.م"):
            self.assertNotIn(token, raw)


class HarnessSafetyTests(unittest.TestCase):

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="b7-bench-test-"))

    def tearDown(self):
        for child in self.tmp.rglob("*"):
            if child.is_file():
                child.unlink()
        for child in sorted(self.tmp.rglob("*"), reverse=True):
            if child.is_dir():
                child.rmdir()
        self.tmp.rmdir()

    def _run(self, *args):
        return subprocess.run(
            [sys.executable, str(HARNESS), *args],
            capture_output=True, text=True, timeout=120, cwd=str(REPO_ROOT))

    def test_dry_run_is_default_and_writes_nothing(self):
        out = self.tmp / "plan.json"
        result = self._run("--out", str(out))
        self.assertEqual(result.returncode, 0, result.stderr)
        plan = json.loads(result.stdout)
        self.assertEqual(plan["mode"], "dry-run")
        self.assertFalse(plan["writes"])
        self.assertEqual(plan["fixtures"]["briefs"], 24)
        self.assertEqual(plan["fixtures"]["sha256"],
                         hashlib.sha256(FIXTURES.read_bytes()).hexdigest())
        self.assertFalse(out.exists())

    def test_explicit_dry_run_flag_also_writes_nothing(self):
        out = self.tmp / "plan2.json"
        result = self._run("--dry-run", "--out", str(out))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(out.exists())

    def test_run_writes_manifest_outside_repository(self):
        out = self.tmp / "arm-a.json"
        result = self._run("--run", "--repeats", "1", "--out", str(out))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(out.exists())
        manifest = json.loads(out.read_text(encoding="utf-8"))
        self.assertEqual(manifest["mode"], "execute")
        self.assertFalse(manifest["persisted"])
        self.assertEqual(manifest["fixtures"]["briefs"], 24)
        self.assertFalse(str(out).startswith(str(REPO_ROOT)))

    def test_output_inside_repository_is_refused(self):
        out = REPO_ROOT / "local" / "benchmark-should-not-exist.json"
        try:
            result = self._run("--run", "--out", str(out))
            self.assertEqual(result.returncode, 2)
            self.assertIn("refusing", result.stderr)
            self.assertFalse(out.exists())
        finally:
            if out.exists():
                out.unlink()

    def test_unknown_arm_is_refused(self):
        result = self._run("--arm", "ollama", "--run")
        self.assertEqual(result.returncode, 2)
        self.assertIn("not implemented", result.stderr)

    def test_model_arm_dry_run_names_the_model_without_running(self):
        out = self.tmp / "model-plan.json"
        result = self._run("--arm", "dorna1", "--out", str(out))
        self.assertEqual(result.returncode, 0, result.stderr)
        plan = json.loads(result.stdout)
        self.assertEqual(plan["mode"], "dry-run")
        self.assertFalse(plan["writes"])
        self.assertEqual(plan["model"]["name"],
                         "partai/dorna-llama3:8b-instruct-q4_0")
        self.assertEqual(plan["model"]["arm_label"], "B")
        self.assertFalse(out.exists())

    def test_model_output_inside_repository_is_refused(self):
        out = REPO_ROOT / "local" / "model-benchmark-should-not-exist.json"
        try:
            result = self._run("--arm", "qwen", "--run", "--out", str(out))
            self.assertEqual(result.returncode, 2)
            self.assertIn("refusing", result.stderr)
            self.assertFalse(out.exists())
        finally:
            if out.exists():
                out.unlink()

    def test_repeats_must_be_positive(self):
        result = self._run("--repeats", "0")
        self.assertEqual(result.returncode, 2)

    def test_harness_has_no_top_level_network_import(self):
        # Arm A must stay offline; the model path imports its network /
        # transport modules lazily inside functions.
        tree = ast.parse(HARNESS.read_text(encoding="utf-8"))
        imported = set()
        for node in tree.body:
            if isinstance(node, ast.Import):
                imported.update(alias.name.split(".")[0]
                                for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imported.add(node.module.split(".")[0])
        for forbidden in ("socket", "urllib", "http", "requests", "httpx",
                          "ollama", "services"):
            self.assertNotIn(forbidden, imported)
        source = HARNESS.read_text(encoding="utf-8")
        for line in source.splitlines():
            if line.lstrip().startswith(("import urllib",
                                         "from services.ollama_transport")):
                self.assertTrue(line.startswith("    "), line)
                self.assertFalse(line.startswith("import "), line)


class ArmAManifestTests(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.doc = _doc()
        cls.manifest = bench.build_manifest(cls.doc, FIXTURES, repeats=1)

    def test_every_channel_is_contract_valid(self):
        summary = self.manifest["summary"]
        self.assertEqual(summary["channels"], 72)
        self.assertEqual(summary["contract_valid_channels"], 72)
        self.assertEqual(summary["contract_valid_briefs"], 24)
        self.assertTrue(summary["all_channels_valid"])

    def test_zero_unsupported_claims_and_placeholders(self):
        summary = self.manifest["summary"]
        self.assertEqual(summary["critical_unsupported_claims"], 0)
        self.assertEqual(summary["placeholder_hits"], 0)
        for brief in self.manifest["briefs"]:
            for channel in brief["channels"].values():
                self.assertEqual(channel["invented_facts"], [], brief["id"])
                self.assertEqual(channel["hygiene"], [], brief["id"])
                self.assertEqual(channel["vocabulary"], [], brief["id"])

    def test_channel_caps_and_seo_bounds(self):
        summary = self.manifest["summary"]
        self.assertLessEqual(summary["telegram_rendered_max_chars"],
                             summary["telegram_cap"])
        meta = summary["meta_description_chars"]
        self.assertGreaterEqual(meta["min"], 50)
        self.assertLessEqual(meta["max"], 160)
        self.assertEqual(meta["at_or_above_target"] + meta["below_target"], 24)
        for brief in self.manifest["briefs"]:
            seo = brief["channels"]["seo_copy"]["lengths"]
            self.assertTrue(seo["meta_title_within_bound"], brief["id"])
            self.assertTrue(seo["keywords_within_bounds"], brief["id"])

    def test_notes_are_not_rendered_by_arm_a(self):
        complete = _brief(self.manifest, "B01")
        text = _all_payload_text(complete)
        self.assertNotIn("سرمه", text)
        self.assertNotIn("۳۸", text)
        self.assertFalse(complete["notes_rendered"])
        self.assertTrue(complete["notes_present"])

    def test_claim_ledger_is_supported_only(self):
        for brief in self.manifest["briefs"]:
            for name, channel in brief["channels"].items():
                for claim in channel["claim_ledger"]["asserted"]:
                    self.assertTrue(claim["supported"],
                                    f"{brief['id']} {name} {claim}")

    def test_reproducible_payload_digest(self):
        again = bench.build_manifest(self.doc, FIXTURES, repeats=1)
        self.assertEqual(self.manifest["summary"]["payload_sha256"],
                         again["summary"]["payload_sha256"])
        self.assertTrue(self.manifest["summary"]["reproducible"])

    def test_provenance_is_recorded(self):
        self.assertEqual(self.manifest["arm"], "renderer")
        self.assertIsNone(self.manifest["model"])
        self.assertIsNone(self.manifest["decoding"])
        self.assertEqual(
            self.manifest["fixtures"]["sha256"],
            hashlib.sha256(FIXTURES.read_bytes()).hexdigest())
        self.assertEqual(self.manifest["fixtures"]["strata"],
                         {"adversarial": 4, "complete": 6, "sparse": 6,
                          "typical": 8})
        env = self.manifest["environment"]
        self.assertTrue(env["python"])
        self.assertIsInstance(env["git_dirty"], bool)

    def test_per_channel_latency_is_separate_from_bridge_budget(self):
        latency = self.manifest["briefs"][0]["latency_ms"]
        self.assertEqual(set(latency["per_channel_render"]),
                         set(bench.CHANNEL_ORDER))
        for name in bench.CHANNEL_ORDER:
            self.assertEqual(latency["per_channel_render"][name]["count"], 1)
            self.assertIsNotNone(
                latency["per_channel_render"][name]["p50"])
        self.assertEqual(latency["bridge_workload_total"]["count"], 1)
        bridge = self.manifest["bridge"]
        self.assertEqual(bridge["timeout_ms"], 20_000)
        self.assertEqual(bridge["bridge_viability"], "not-assessed")
        joined = " ".join(self.manifest["latency_notes"])
        self.assertIn("not the B7 bridge's budget", joined)
        self.assertIn("per-channel timing alone", joined)


class ModelArmTests(unittest.TestCase):
    """Arms B/C, exercised through an injected fake transport (no daemon)."""

    def _one_brief(self):
        entry = _entry(_doc(), "B01")
        return {"fixture_id": "test-one", "briefs": [entry]}, entry

    def _canned_transport(self, entry, calls):
        brief = bench.brief_from_entry(entry)
        facts = bench.facts_from_brief(brief)
        renderer = bench.FashionTemplateRenderer()
        by_schema = {bench.CHANNEL_SCHEMAS[name]: renderer.render(name, facts)
                     for name in bench.CHANNEL_ORDER}

        def transport(request_dict):
            calls.append({"ok": True, "wall_ms": 123.0})
            return {
                "message": {"content": json.dumps(
                    by_schema[request_dict["_schema_id"]],
                    ensure_ascii=False)},
                "model": "fake:latest",
                "done_reason": "stop",
                "total_duration": 2_000_000_000,
                "load_duration": 1_000_000_000,
                "prompt_eval_count": 120,
                "eval_count": 60,
                "eval_duration": 900_000_000,
            }

        return transport

    def _metadata(self, label):
        return {"name": f"fake-{label}:latest", "digest": "deadbeef",
                "size_bytes": 4_294_967_296, "size_gib": 4.0,
                "quantization": "Q4_0", "context_length": 8192}

    def test_model_arm_mapping_is_explicit(self):
        self.assertEqual(bench.MODEL_ARMS["dorna1"]["label"], "B")
        self.assertEqual(bench.MODEL_ARMS["qwen"]["label"], "C")
        self.assertEqual(bench.MODEL_ARMS["dorna1"]["model"],
                         "partai/dorna-llama3:8b-instruct-q4_0")
        self.assertEqual(bench.MODEL_ARMS["qwen"]["model"], "qwen2.5:7b")
        self.assertEqual((bench.MODEL_TEMPERATURE, bench.MODEL_SEED,
                          bench.MODEL_NUM_CTX, bench.MODEL_MAX_TOKENS,
                          bench.MODEL_MAX_ATTEMPTS), (0.2, 42, 8192, 1024, 2))

    def test_valid_model_output_shares_arm_a_checks(self):
        doc, entry = self._one_brief()
        calls = []

        def factory():
            engine, recorder = bench.build_model_engine(
                "fake:latest", transport=self._canned_transport(entry, calls),
                recorder=calls)
            return engine, recorder

        manifest = bench.build_model_manifest(
            doc, FIXTURES, arm="qwen", engine_factory=factory, repeats=1,
            model_metadata=self._metadata("qwen"))
        summary = manifest["summary"]
        self.assertEqual(manifest["arm"], "qwen")
        self.assertEqual(manifest["arm_label"], "C")
        self.assertEqual(manifest["provider"], "ollama")
        self.assertEqual(manifest["model"]["arm_label"], "C")
        self.assertEqual(summary["channels"], 3)
        self.assertEqual(summary["contract_valid_channels"], 3)
        self.assertEqual(summary["retries"], 0)
        self.assertEqual(summary["attempts"], 3)
        self.assertEqual(summary["refusal_rate"], 0.0)
        self.assertEqual(summary["failed_channels"], [])
        self.assertEqual(manifest["reliability"]["retries"], 0)
        decoding = manifest["decoding"]
        self.assertEqual(decoding["temperature"], 0.2)
        self.assertEqual(decoding["seed"], 42)
        self.assertEqual(decoding["num_ctx"], 8192)
        self.assertEqual(manifest["latency"]["cold_first_call_ms"], 123.0)
        self.assertIsNotNone(manifest["latency"]["warm_whole_request"]["p50"])
        self.assertEqual(set(manifest["latency"]["per_channel"]),
                         set(bench.CHANNEL_ORDER))
        self.assertEqual(manifest["bridge"]["bridge_viability"],
                         "not-assessed")
        self.assertEqual(manifest["fixtures"]["sha256"],
                         hashlib.sha256(FIXTURES.read_bytes()).hexdigest())

    def test_failed_model_output_is_recorded_not_repaired(self):
        doc, _ = self._one_brief()

        def failing_transport(request_dict):
            raise RuntimeError("transport down")

        def factory():
            return bench.build_model_engine("fake:latest",
                                            transport=failing_transport)

        manifest = bench.build_model_manifest(
            doc, FIXTURES, arm="dorna1", engine_factory=factory, repeats=1,
            model_metadata=self._metadata("dorna"))
        summary = manifest["summary"]
        self.assertEqual(summary["contract_valid_channels"], 0)
        self.assertEqual(summary["refusal_rate"], 1.0)
        self.assertEqual(summary["retries"], 3)  # one retry per channel
        self.assertEqual(summary["attempts"], 6)
        self.assertEqual(len(summary["failed_channels"]), 3)
        self.assertEqual(manifest["reliability"]["failed_attempts"], 6)
        self.assertEqual(len(manifest["reliability"]["retried_channels"]), 3)
        for channel in manifest["briefs"][0]["channels"].values():
            self.assertFalse(channel["schema_valid"])
            self.assertIn("transport down", channel["error"])
            self.assertEqual(len(channel["attempts"]), 2)

    def test_model_metadata_records_digest_and_license_presence(self):
        def fetch(url, payload=None):
            if url.endswith("/api/version"):
                return {"version": "0.40.19"}
            if url.endswith("/api/tags"):
                return {"models": [{
                    "name": "fake:latest", "digest": "abc123",
                    "size": 4_294_967_296,
                    "modified_at": "2026-12-05T00:00:00Z",
                    "capabilities": ["completion"],
                    "details": {"format": "gguf", "family": "llama",
                                "parameter_size": "8B",
                                "quantization_level": "Q4_0",
                                "context_length": 8192,
                                "embedding_length": 4096}}]}
            return {"system": "prompt", "license": ""}

        meta = bench.collect_model_metadata("fake:latest", fetch=fetch)
        self.assertEqual(meta["digest"], "abc123")
        self.assertEqual(meta["size_gib"], 4.0)
        self.assertEqual(meta["quantization"], "Q4_0")
        self.assertEqual(meta["context_length"], 8192)
        self.assertFalse(meta["license_present_in_manifest"])
        self.assertIsNone(meta["license_first_line"])
        self.assertEqual(meta["ollama_version"], "0.40.19")

    def test_missing_model_is_refused(self):
        def fetch(url, payload=None):
            if url.endswith("/api/version"):
                return {"version": "0.40.19"}
            if url.endswith("/api/tags"):
                return {"models": []}
            return {}

        with self.assertRaises(ValueError):
            bench.collect_model_metadata("absent:latest", fetch=fetch)


class CategoryCopyQualityTests(unittest.TestCase):
    """Taxonomy-aware framing on the benchmark's own fixed briefs."""

    FORMAL = ("پیراهن مجلسی", "حریر", "زمستان")
    OUTERWEAR = ("کاپشن کتان", "کتان", "پاییز")
    KNITWEAR = ("بلوز بافت", "پشم", "زمستان")
    SPORTY = ("ست ورزشی", "نخ", "تابستان")
    LOUNGEWEAR = ("ست خانگی", "نخ", "زمستان")
    ACCESSORIES = ("کیف چرم", "چرم", "پاییز")

    def _pack(self, product, tone="luxury"):
        title, fabric, season = product
        return render_pack(title=title, fabric_type=fabric,
                           season=season, tone=tone)

    def test_sample_classes_are_inferred(self):
        self.assertEqual(infer_garment_category(self.FORMAL[0]), "formal")
        self.assertEqual(infer_garment_category(self.OUTERWEAR[0]), "casual")
        self.assertEqual(infer_garment_category(self.KNITWEAR[0]),
                         "seasonal")
        self.assertEqual(infer_garment_category(self.SPORTY[0]), "sporty")
        self.assertEqual(infer_garment_category(self.LOUNGEWEAR[0]),
                         "loungewear")
        self.assertEqual(infer_garment_category(self.ACCESSORIES[0]),
                         "accessories")

    def test_formal_dress_has_no_everyday_styling(self):
        for tone in ("luxury", "casual", "trendy"):
            text = json.dumps(
                self._pack(self.FORMAL, tone).to_dict(), ensure_ascii=False)
            with self.subTest(tone=tone):
                self.assertNotIn("روزمره", text)
                self.assertTrue(
                    any(word in text for word in ("رسمی", "مهمانی",
                                                  "مناسبت")), text)

    def test_outerwear_avoids_fabric_repetition(self):
        text = json.dumps(self._pack(self.OUTERWEAR).to_dict(),
                          ensure_ascii=False)
        self.assertNotIn("پارچهٔ کتان", text)
        self.assertIn("جنس: کتان", text)

    def test_knitwear_uses_layering_wording(self):
        for tone in ("luxury", "casual", "trendy"):
            text = json.dumps(
                self._pack(self.KNITWEAR, tone).to_dict(), ensure_ascii=False)
            with self.subTest(tone=tone):
                self.assertIn("لایه", text)

    def test_tones_diverge_on_the_same_garment(self):
        for product in (self.FORMAL, self.OUTERWEAR, self.KNITWEAR):
            metas = {tone: self._pack(product, tone).channel("seo_copy")[
                "meta_description_fa"] for tone in ("luxury", "casual",
                                                    "trendy")}
            with self.subTest(product=product[0]):
                self.assertEqual(len(set(metas.values())), 3, metas)
                for meta in metas.values():
                    self.assertTrue(50 <= len(meta) <= 160, len(meta))

    def test_new_categories_use_their_own_pairings(self):
        pairings = {
            self.SPORTY: "کتانی",
            self.LOUNGEWEAR: "صندل خانگی",
            self.ACCESSORIES: "ست ساده",
        }
        for product, piece in pairings.items():
            text = json.dumps(self._pack(product).to_dict(),
                              ensure_ascii=False)
            with self.subTest(product=product[0]):
                self.assertIn(piece, text)
                self.assertNotIn("رسمی", text)

    def test_promo_tone_renders_all_channels_without_a_discount(self):
        for product in (self.FORMAL, self.OUTERWEAR, self.SPORTY,
                        self.LOUNGEWEAR, self.ACCESSORIES):
            pack = self._pack(product, "promo")
            text = json.dumps(pack.to_dict(), ensure_ascii=False)
            with self.subTest(product=product[0]):
                self.assertNotIn("تخفیف", text)
                self.assertIn("پیشنهاد ویژه", text)
                for channel, payload in pack.channels.items():
                    self.assertTrue(payload, channel)

    def test_compound_season_brief_renders_cleanly(self):
        # The seeded «مانتو کتان جلو بسته» used to fail the near-miss guard.
        product = ("مانتو کتان جلو بسته", "کتان", "بهار و تابستان")
        for tone in ("luxury", "promo", "minimal"):
            pack = self._pack(product, tone)
            with self.subTest(tone=tone):
                self.assertIn("#بهار_و_تابستان",
                              pack.channel("instagram_caption")["hashtags"])
                meta = pack.channel("seo_copy")["meta_description_fa"]
                self.assertTrue(50 <= len(meta) <= 160, len(meta))

    def test_all_fixture_briefs_avoid_a_size_guide_keyword(self):
        renderer = bench.FashionTemplateRenderer()
        for entry in _doc()["briefs"]:
            facts = bench.facts_from_brief(bench.brief_from_entry(entry))
            payload = renderer.render("seo_copy", facts)
            with self.subTest(brief=entry["id"]):
                self.assertTrue(payload["seo_keywords"])
                self.assertNotIn("راهنمای سایز", payload["seo_keywords"])
                self.assertNotIn("راهنمای سایز", payload["meta_description_fa"])
                self.assertNotIn("راهنمای سایز", payload["web_copy_fa"])


if __name__ == "__main__":
    unittest.main()
