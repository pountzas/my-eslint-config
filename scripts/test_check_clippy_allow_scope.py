"""Unit tests for rust/scripts/check_clippy_allow_scope.py."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT_DIR = ROOT / "rust" / "scripts"
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import check_clippy_allow_scope as checker  # noqa: E402


class CheckClippyAllowScopeTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def write(self, rel: str, content: str) -> Path:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return path

    def scan(self) -> list[str]:
        errors: list[str] = []
        for path, rel_parts in checker.iter_rust_sources(self.root):
            errors.extend(checker.scan_file(path, rel_parts))
        return errors

    def test_reasoned_item_allow_on_fn_passes(self) -> None:
        self.write(
            "src/lib.rs",
            '#[allow(clippy::too_many_lines, reason = "entry")]\npub fn run() {}\n',
        )
        self.assertEqual(self.scan(), [])

    def test_pub_mod_with_cast_allow_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy::cast_possible_truncation)]\npub mod companion;\n",
        )
        errors = self.scan()
        self.assertEqual(len(errors), 1)
        self.assertIn("cast lint allow/expect", errors[0])

    def test_pub_crate_mod_with_expect_cast_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "#[expect(clippy::cast_lossless)]\npub(crate) mod inner;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_cast_not_first_in_attr_still_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy::too_many_lines, clippy::cast_ptr_alignment)]\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_multiline_attr_before_mod(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(\n    clippy::cast_sign_loss,\n)]\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_cfg_between_cast_allow_and_mod(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy::cast_precision_loss)]\n#[cfg(feature = \"x\")]\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_inner_allow_trailing_comment_does_not_hide_missing_reason(self) -> None:
        self.write(
            "build.rs",
            "#![allow(clippy::print_stdout)] // build script\nfn main() {}\n",
        )
        errors = self.scan()
        self.assertEqual(len(errors), 1)
        self.assertIn("unreasoned", errors[0])

    def test_inner_allow_reason_in_trailing_comment_does_not_count(self) -> None:
        self.write(
            "src/lib.rs",
            '#![allow(clippy::panic)] // reason = "x"\n',
        )
        self.assertEqual(len(self.scan()), 1)

    def test_inner_allow_reason_on_later_line_fails(self) -> None:
        self.write(
            "build.rs",
            "#![allow(clippy::print_stdout)] // note\n// reason = \"nope\"\nfn main() {}\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_indented_inner_allow_caught(self) -> None:
        self.write(
            "build.rs",
            "  #![allow(clippy::panic)]\nfn main() {}\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_tests_dir_skipped_for_inner_allow(self) -> None:
        self.write(
            "tests/integration.rs",
            "#![allow(clippy::unwrap_used)]\n",
        )
        self.assertEqual(self.scan(), [])

    def test_scan_root_under_parent_target_dir_still_scans(self) -> None:
        """Use paths relative to the scan root, not absolute path segments."""
        scan_root = self.root / "workspace" / "target" / "crate"
        lib = scan_root / "src" / "lib.rs"
        lib.parent.mkdir(parents=True, exist_ok=True)
        lib.write_text(
            "#[allow(clippy::cast_possible_truncation)]\nmod m;\n",
            encoding="utf-8",
        )
        errors: list[str] = []
        for path, rel_parts in checker.iter_rust_sources(scan_root):
            errors.extend(checker.scan_file(path, rel_parts))
        self.assertEqual(len(errors), 1)

    def test_main_entry_point(self) -> None:
        self.write("src/lib.rs", "pub fn ok() {}\n")
        self.assertEqual(checker.main([str(self.root)]), 0)

    def test_one_line_item_allow_before_mod_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy::cast_possible_truncation)] mod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_pub_on_separate_line_before_mod_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy::cast_possible_truncation)]\npub\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_inner_allow_paren_on_next_line_fails_without_reason(self) -> None:
        self.write(
            "build.rs",
            "#![allow\n(clippy::print_stdout)]\nfn main() {}\n",
        )
        errors = self.scan()
        self.assertEqual(len(errors), 1)
        self.assertIn("unreasoned", errors[0])

    def test_cast_path_allows_whitespace(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy :: cast_lossless)]\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_block_comment_before_mod_still_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "/* agent note */\n#[allow(clippy::cast_sign_loss)]\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_bracket_inside_reason_string_does_not_break_parsing(self) -> None:
        self.write(
            "src/lib.rs",
            '#[allow(clippy::too_many_lines, reason = "nested ] bracket")]\npub fn ok() {}\n',
        )
        self.assertEqual(self.scan(), [])

    def test_cast_in_reason_string_on_mod_allow_not_flagged(self) -> None:
        self.write(
            "src/lib.rs",
            '#[allow(clippy::too_many_lines, reason = "mentions clippy::cast_possible_truncation")]\nmod m;\n',
        )
        self.assertEqual(self.scan(), [])

    def test_cast_in_line_comment_before_mod_not_flagged(self) -> None:
        self.write(
            "src/lib.rs",
            "// clippy::cast_possible_truncation\nmod m;\n",
        )
        self.assertEqual(self.scan(), [])

    def test_block_comment_reason_marker_does_not_satisfy_inner_allow(self) -> None:
        self.write(
            "build.rs",
            "/* reason = \"ignored\" */\n#![allow(clippy::print_stdout)]\nfn main() {}\n",
        )
        errors = self.scan()
        self.assertEqual(len(errors), 1)
        self.assertIn("unreasoned", errors[0])

    def test_cast_in_raw_string_before_mod_not_flagged(self) -> None:
        self.write(
            "src/lib.rs",
            'const _DOC: &str = r#"clippy::cast_possible_truncation"#;\nmod m;\n',
        )
        self.assertEqual(self.scan(), [])

    def test_missing_scan_root_exits_nonzero(self) -> None:
        missing = self.root / "no-such-crate"
        self.assertEqual(checker.main([str(missing)]), 1)

    def test_file_scan_root_exits_nonzero(self) -> None:
        file_root = self.write("src/lib.rs", "pub fn ok() {}\n")
        self.assertEqual(checker.main([str(file_root)]), 1)

    def test_trailing_blank_line_does_not_crash(self) -> None:
        self.write("src/lib.rs", "pub fn run() {}\n\n")
        self.assertEqual(self.scan(), [])

    def test_multiline_block_comment_does_not_crash(self) -> None:
        self.write("src/lib.rs", "/*\nnote\n*/\npub fn run() {}\n")
        self.assertEqual(self.scan(), [])

    def test_bracket_inside_cast_reason_still_flags_mod(self) -> None:
        self.write(
            "src/lib.rs",
            '#[allow(clippy::cast_possible_truncation, reason = "FFI guarantees values in [0, 256)")]\nmod m;\n',
        )
        self.assertEqual(len(self.scan()), 1)

    def test_block_comment_between_cast_allow_and_mod_fails(self) -> None:
        self.write(
            "src/lib.rs",
            "#[allow(clippy::cast_possible_truncation)]\n/* skip */\nmod m;\n",
        )
        self.assertEqual(len(self.scan()), 1)

    def test_mod_token_inside_function_body_is_not_a_module(self) -> None:
        self.write(
            "src/lib.rs",
            '#[allow(clippy::cast_lossless, reason = "local cast")]\npub fn run() { let _ = stringify!(mod example); }\n',
        )
        self.assertEqual(self.scan(), [])

    def test_inner_allow_inside_raw_string_not_flagged(self) -> None:
        self.write(
            "build.rs",
            'const S: &str = r#"\n#![allow(clippy::unwrap_used)]\n"#;\nfn main() {}\n',
        )
        self.assertEqual(self.scan(), [])


if __name__ == "__main__":
    unittest.main()