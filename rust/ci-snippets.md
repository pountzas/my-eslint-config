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

In **this** repo the script lives at [`rust/scripts/check_clippy_allow_scope.py`](scripts/check_clippy_allow_scope.py). Copy that file into each consumer repo (for example `scripts/check_clippy_allow_scope.py`) and wire the step below.

The script walks `*.rs` under a crate root (paths relative to that root), skips only `target/` under the scan root, and:

1. In `lib.rs` / `main.rs` only: parses full `#[allow(...)]` / `#[expect(...)]` attributes (including multi-line and stacked `#[cfg(...)]` between them). Fails when any attribute contains `clippy::cast_` and the next significant item is `mod` / `pub mod` / `pub(crate) mod` / etc.
2. In non-test sources: fails on `#![allow(...)]` (including indented inner attrs) without `reason =` inside the attribute brackets (`//` comments are stripped for parsing; trailing `//` on the closing line does not count). Only the inner-allow check skips files under a `tests/` directory.
3. Integration tests under `tests/` may keep a single reasoned `#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic, reason = "...")]` header because that check skips `tests/`; cast-before-`mod` scanning still runs there.
4. Does not flag item-level `#[allow(..., reason = "...")]` on functions unless they sit directly above a `mod` with a cast lint (for example `#[allow(clippy::too_many_lines, reason = "...")]` on `pub fn run()` is fine).

Consumer workflow step (Tauri `src-tauri`; change the path for workspace layouts):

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