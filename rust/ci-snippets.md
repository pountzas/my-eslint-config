# CI snippets

Copy into the repo workflow that already builds Rust. Pin third-party actions to a commit SHA, matching pountzas repos.

Reference: [EmbarkStudios/cargo-deny-action v2.1.5](https://github.com/EmbarkStudios/cargo-deny-action/releases/tag/v2.1.5) (`bb119f768ea239e765aeaef5769558d4f21213aa`).

## Rustfmt and Clippy

Use the same toolchain pin as the existing job (for example `1.96.0` or `stable`). Add `rustfmt` and `clippy` components. Run fmt and Clippy in separate steps (not one combined `run:` block).

```yaml
# Example: after actions-rust-lang/setup-rust-toolchain (adjust inputs to match the repo)
- name: Check formatting
  run: cargo fmt --check

- name: Clippy
  run: cargo clippy --locked --all-targets -- -D warnings
```

`[lints]` in `Cargo.toml` already denies the Clippy groups; `-D warnings` also fails the job on rustc warnings.

For a virtual workspace, run these from the workspace root with the same flags your crate layout needs (`--workspace`, `--all-targets`, etc.). For an excluded Tauri crate, add a second job or steps rooted at that crate directory.

## Blanket Clippy allows

Optional guardrail for agents that add module-wide cast allows or unreasoned crate-level `allow` attributes. It does **not** replace Clippy or `allow_attributes_without_reason`; it catches two high-risk patterns called out in [`README.md`](README.md#allow-attributes).

Copy `scripts/check_clippy_allow_scope.py` into the consumer repo (path is up to you; adjust the workflow step). The script walks `*.rs` under a crate root (default `.`), skips `target/`, and:

1. In `lib.rs` / `main.rs` only: fails when a line matches `#[allow(clippy::cast` and the next non-empty line is a `mod` item (module-level cast suppression).
2. In non-test sources: fails on `#![allow(...)]` without `reason =` anywhere in the attribute (multi-line attributes included).
3. Skips paths under a `tests/` directory so integration tests may keep a single reasoned `#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic, reason = "...")]` header.
4. Does not inspect item-level `#[allow(..., reason = "...")]` on functions or statements (for example `#[allow(clippy::too_many_lines, reason = "...")]` on `pub fn run()`).

```python
#!/usr/bin/env python3
"""CI guard: module-level cast allows and unreasoned inner allow attributes."""
from __future__ import annotations

import re
import sys
from pathlib import Path

CAST_ALLOW = re.compile(r"#\s*\[\s*allow\s*\(\s*clippy::cast", re.IGNORECASE)
MOD_LINE = re.compile(r"^\s*mod\s+")
INNER_ALLOW = re.compile(r"^#!\s*\[\s*allow\s*\(", re.IGNORECASE)
REASON = re.compile(r"\breason\s*=")


def is_under_tests(path: Path) -> bool:
    return "tests" in path.parts


def next_nonempty(lines: list[str], start: int) -> int | None:
    for j in range(start, len(lines)):
        if lines[j].strip():
            return j
    return None


def inner_allow_blocks(lines: list[str]) -> list[tuple[int, str]]:
    blocks: list[tuple[int, str]] = []
    i = 0
    while i < len(lines):
        if not INNER_ALLOW.match(lines[i]):
            i += 1
            continue
        start = i
        parts = [lines[i]]
        while i < len(lines) and not parts[-1].rstrip().endswith("]"):
            i += 1
            if i >= len(lines):
                break
            parts.append(lines[i])
        blocks.append((start + 1, "\n".join(parts)))
        i += 1
    return blocks


def scan_file(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    errors: list[str] = []

    if path.name in ("lib.rs", "main.rs"):
        for i, line in enumerate(lines):
            if not CAST_ALLOW.search(line):
                continue
            nxt = next_nonempty(lines, i + 1)
            if nxt is not None and MOD_LINE.match(lines[nxt]):
                errors.append(
                    f"{path}:{i + 1}: #[allow(clippy::cast*)] must not apply to the next `mod`"
                )

    if not is_under_tests(path):
        for line_no, block in inner_allow_blocks(lines):
            if not REASON.search(block):
                errors.append(
                    f"{path}:{line_no}: unreasoned #![allow(...)] in non-test source"
                )

    return errors


def main() -> int:
    roots = [Path(p) for p in sys.argv[1:]] or [Path(".")]
    errors: list[str] = []
    for root in roots:
        root = root.resolve()
        for path in sorted(root.rglob("*.rs")):
            if "target" in path.parts:
                continue
            errors.extend(scan_file(path))

    if errors:
        for msg in errors:
            print(msg, file=sys.stderr)
        return 1
    print("check_clippy_allow_scope: ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

Workflow step (Tauri `src-tauri`; change the path for workspace layouts):

```yaml
- name: Blanket Clippy allows
  run: python3 scripts/check_clippy_allow_scope.py src-tauri
```

## cargo-deny

Use `command: check` (the action default) so advisories, bans, licenses, and sources all run. Keep existing `cargo audit` jobs; do not replace them with this snippet alone.

Single crate at `src-tauri`:

```yaml
- uses: EmbarkStudios/cargo-deny-action@bb119f768ea239e765aeaef5769558d4f21213aa # v2.1.5
  with:
    manifest-path: src-tauri/Cargo.toml
```

Virtual workspace plus an excluded desktop crate (run twice):

```yaml
- uses: EmbarkStudios/cargo-deny-action@bb119f768ea239e765aeaef5769558d4f21213aa # v2.1.5
  with:
    manifest-path: Cargo.toml

- uses: EmbarkStudios/cargo-deny-action@bb119f768ea239e765aeaef5769558d4f21213aa # v2.1.5
  with:
    manifest-path: apps/desktop/src-tauri/Cargo.toml
```

Place `deny.toml` at the repo root (or under `.cargo/`) per [cargo-deny discovery](https://embarkstudios.github.io/cargo-deny/checks/cfg.html).