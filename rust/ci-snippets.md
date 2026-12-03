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