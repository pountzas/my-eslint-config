"""Unit tests for scripts/sync_rust_templates.py (no gh calls)."""

from __future__ import annotations

import shutil
import sys
import tempfile
import unittest
from pathlib import Path

_SCRIPTS_DIR = Path(__file__).resolve().parent
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))

from sync_rust_templates import (
    MARKER_BEGIN,
    MARKER_END,
    ConsumerSyncPlan,
    apply_consumer_sync,
    build_marked_lints_block,
    compare_consumer,
    has_marked_lints_block,
    load_consumers,
    merge_deny_toml,
    merge_flat_toml,
    plan_consumer_sync,
)

ROOT = Path(__file__).resolve().parents[1]
TESTDATA = Path(__file__).resolve().parent / "testdata" / "rust-sync"
FIXTURE_TEMPLATES = TESTDATA / "templates"
CONSUMERS_JSON = ROOT / "rust" / "consumers.json"


class MarkedLintsBlockTests(unittest.TestCase):
    def test_build_package_block_includes_markers(self) -> None:
        block = build_marked_lints_block(
            FIXTURE_TEMPLATES / "lints.Cargo.toml", lints_kind="package"
        )
        self.assertIn(MARKER_BEGIN, block)
        self.assertIn(MARKER_END, block)
        self.assertIn("[lints.rust]", block)
        self.assertIn("[lints.clippy]", block)
        self.assertIn("new_template_lint", block)

    def test_build_workspace_block_uses_workspace_tables(self) -> None:
        block = build_marked_lints_block(
            FIXTURE_TEMPLATES / "lints.Cargo.toml", lints_kind="workspace"
        )
        self.assertIn("[workspace.lints.rust]", block)
        self.assertIn("[workspace.lints.clippy]", block)
        self.assertNotIn("\n[lints.clippy]", block)

    def test_has_marked_lints_block(self) -> None:
        adopted = (TESTDATA / "adopted-with-extra-lint" / "Cargo.toml").read_text(
            encoding="utf-8"
        )
        bare = (TESTDATA / "not-adopted" / "Cargo.toml").read_text(encoding="utf-8")
        self.assertTrue(has_marked_lints_block(adopted))
        self.assertFalse(has_marked_lints_block(bare))


class MergeTomlTests(unittest.TestCase):
    def test_merge_flat_toml_keeps_app_extras_and_updates_template_keys(self) -> None:
        consumer = {
            "allow-unwrap-in-tests": True,
            "app-extra-allow": True,
        }
        template = {
            "allow-unwrap-in-tests": True,
            "allow-expect-in-tests": True,
            "new-template-key": True,
        }
        merged, changed = merge_flat_toml(
            consumer,
            template,
            preserve_keys={"edition", "style_edition"},
        )
        self.assertTrue(changed)
        self.assertTrue(merged["app-extra-allow"])
        self.assertTrue(merged["new-template-key"])
        self.assertTrue(merged["allow-expect-in-tests"])

    def test_merge_flat_toml_preserves_edition_when_already_set(self) -> None:
        consumer = {"edition": "2021", "style_edition": "2021", "max_width": 120}
        template = {
            "edition": "2021",
            "style_edition": "2021",
            "max_width": 100,
            "template_only_key": True,
        }
        merged, _ = merge_flat_toml(
            consumer,
            template,
            preserve_keys={"edition", "style_edition"},
        )
        self.assertEqual(merged["edition"], "2021")
        self.assertEqual(merged["style_edition"], "2021")
        self.assertEqual(merged["max_width"], 100)

    def test_merge_deny_keeps_protected_consumer_values(self) -> None:
        consumer_path = TESTDATA / "adopted-with-extra-lint" / "deny.toml"
        template_path = FIXTURE_TEMPLATES / "deny.toml"
        merged_text, changed = merge_deny_toml(consumer_path, template_path)
        self.assertTrue(changed)
        self.assertIn('targets = ["x86_64-pc-windows-msvc"]', merged_text)
        self.assertIn('ignore = ["RUSTSEC-2026-0001"]', merged_text)
        self.assertIn('"MIT"', merged_text)
        self.assertIn('"Apache-2.0"', merged_text)
        self.assertNotIn("TEMPLATE-LICENSE", merged_text)
        self.assertIn("multiple-versions = \"deny\"", merged_text)


class ConsumerSyncTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.consumer_root = Path(self._tmpdir.name)

    def tearDown(self) -> None:
        self._tmpdir.cleanup()

    def _copy_fixture(self, name: str) -> None:
        src = TESTDATA / name
        for item in src.iterdir():
            dest = self.consumer_root / item.name
            if item.is_dir():
                shutil.copytree(item, dest)
            else:
                shutil.copy2(item, dest)

    def test_plan_waiting_on_first_adoption_without_markers(self) -> None:
        self._copy_fixture("not-adopted")
        plan = plan_consumer_sync(
            consumer_root=self.consumer_root,
            config_dir="",
            template_dir=FIXTURE_TEMPLATES,
            manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
            first_adoption_issue=439,
        )
        self.assertEqual(plan.status, "waiting_first_adoption")
        self.assertIn("439", plan.messages[0])

    def test_compare_differ_when_template_updates_lints(self) -> None:
        self._copy_fixture("adopted-with-extra-lint")
        plan = plan_consumer_sync(
            consumer_root=self.consumer_root,
            config_dir="",
            template_dir=FIXTURE_TEMPLATES,
            manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
            first_adoption_issue=439,
        )
        self.assertEqual(plan.status, "differ")

    def test_apply_keeps_app_specific_lint_and_updates_shared_block(self) -> None:
        self._copy_fixture("adopted-with-extra-lint")
        plan = plan_consumer_sync(
            consumer_root=self.consumer_root,
            config_dir="",
            template_dir=FIXTURE_TEMPLATES,
            manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
            first_adoption_issue=439,
        )
        self.assertIsInstance(plan, ConsumerSyncPlan)
        apply_consumer_sync(plan, dry_run=False)
        cargo = (self.consumer_root / "Cargo.toml").read_text(encoding="utf-8")
        self.assertIn("app_specific_lint", cargo)
        self.assertIn("new_template_lint", cargo)
        clippy = (self.consumer_root / "clippy.toml").read_text(encoding="utf-8")
        self.assertIn("app-extra-allow", clippy)
        self.assertIn("new-template-key", clippy)

    def test_dry_run_does_not_write_files(self) -> None:
        self._copy_fixture("adopted-with-extra-lint")
        before = (self.consumer_root / "Cargo.toml").read_text(encoding="utf-8")
        plan = plan_consumer_sync(
            consumer_root=self.consumer_root,
            config_dir="",
            template_dir=FIXTURE_TEMPLATES,
            manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
            first_adoption_issue=439,
        )
        apply_consumer_sync(plan, dry_run=True)
        after = (self.consumer_root / "Cargo.toml").read_text(encoding="utf-8")
        self.assertEqual(before, after)

    def test_compare_same_when_already_in_sync(self) -> None:
        self._copy_fixture("adopted-with-extra-lint")
        plan = plan_consumer_sync(
            consumer_root=self.consumer_root,
            config_dir="",
            template_dir=ROOT / "rust",
            manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
            first_adoption_issue=439,
        )
        if plan.status == "differ":
            apply_consumer_sync(plan, dry_run=False)
        plan2 = plan_consumer_sync(
            consumer_root=self.consumer_root,
            config_dir="",
            template_dir=ROOT / "rust",
            manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
            first_adoption_issue=439,
        )
        self.assertEqual(plan2.status, "same")


class ConsumersJsonTests(unittest.TestCase):
    def test_consumers_json_lists_only_three_apps(self) -> None:
        consumers = load_consumers(CONSUMERS_JSON)
        self.assertEqual(len(consumers), 3)
        repos = {entry["repo"] for entry in consumers}
        self.assertEqual(
            repos,
            {
                "pountzas/reach-Panel",
                "pountzas/PC-Temp",
                "pountzas/plix_tv",
            },
        )

    def test_plix_tv_workspace_members(self) -> None:
        consumers = load_consumers(CONSUMERS_JSON)
        plix = next(c for c in consumers if c["repo"] == "pountzas/plix_tv")
        self.assertEqual(plix["config_dir"], "")
        self.assertEqual(
            plix["workspace_members_lints_workspace"],
            [
                "crates/media-core/Cargo.toml",
                "crates/media-db/Cargo.toml",
                "crates/media-server/Cargo.toml",
            ],
        )
        kinds = {m["lints_kind"] for m in plix["manifests"]}
        self.assertEqual(kinds, {"workspace", "package"})

    def test_tauri_apps_use_src_tauri_config_dir(self) -> None:
        consumers = load_consumers(CONSUMERS_JSON)
        for repo in ("pountzas/reach-Panel", "pountzas/PC-Temp"):
            entry = next(c for c in consumers if c["repo"] == repo)
            self.assertEqual(entry["config_dir"], "src-tauri")


class CompareConsumerHelperTests(unittest.TestCase):
    def test_compare_consumer_report_shape(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copytree(TESTDATA / "adopted-with-extra-lint", root, dirs_exist_ok=True)
            report = compare_consumer(
                consumer_root=root,
                config_dir="",
                template_dir=FIXTURE_TEMPLATES,
                manifests=[{"path": "Cargo.toml", "lints_kind": "package"}],
                first_adoption_issue=439,
            )
            self.assertIn(report["status"], {"same", "differ", "waiting_first_adoption"})
            self.assertIn("files", report)


if __name__ == "__main__":
    unittest.main()