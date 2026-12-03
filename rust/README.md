# Rust lint templates

This git repository is named `my-eslint-config`; the `rust/` folder is **not** an npm package and is unrelated to `@pountzas/eslint-config`.

## Copy, do not depend

Cargo cannot inherit `[lints]` across repositories. Within one workspace, members inherit lints only when the workspace root defines `[workspace.lints]` and each member has `[lints] workspace = true`. See:

- [The `[lints]` section](https://doc.rust-lang.org/cargo/reference/manifest.html#the-lints-section) (MSRV 1.74)
- [Workspace lint inheritance](https://doc.rust-lang.org/cargo/reference/workspaces.html#the-lints-table)

**Copy these files into each app repo** and keep them in sync by hand when templates change. Do not path-depend on this repository from `Cargo.toml`.

## Files

| File | Purpose |
| --- | --- |
| `lints.Cargo.toml` | Snippet for package or workspace `[lints]` / `[workspace.lints]` (Clippy `all`, `pedantic`, and selected restriction lints at `deny`) |
| `clippy.toml` | Test allowances only (`allow-*-in-tests`); add other allows next to code with a one-line reason |
| `rustfmt.toml` | Stable rustfmt options ([docs](https://rust-lang.github.io/rustfmt/?version=stable)) |
| `deny.toml` | Starter [cargo-deny](https://embarkstudios.github.io/cargo-deny/checks/cfg.html) config — run `cargo deny check licenses` in the consumer repo and trim `[licenses].allow` to what you actually ship |
| `ci-snippets.md` | Workflow fragments for `cargo fmt --check`, Clippy, and `cargo-deny-action` |

Clippy groups and cherry-picked lints: [Clippy lints](https://doc.rust-lang.org/clippy/lints.html), [usage](https://doc.rust-lang.org/clippy/usage.html).

## Consumer repos

Templates target these pountzas Rust apps:

- [pountzas/reach-Panel](https://github.com/pountzas/reach-Panel) — Tauri 2 crate in `src-tauri`
- [pountzas/PC-Temp](https://github.com/pountzas/PC-Temp) — Tauri 2 crate in `src-tauri`
- [pountzas/plix_tv](https://github.com/pountzas/plix_tv) — virtual workspace plus excluded `apps/desktop/src-tauri`

Each consumer issue copies these files, merges `[lints]` into the right `Cargo.toml`(s), places `clippy.toml`, `rustfmt.toml`, and `deny.toml` at the repo root (or `.cargo/` for deny), wires `ci-snippets.md` into CI, then fixes every lint violation.

## Agent checklist

1. Copy the file set; do not add a shared `rust-toolchain.toml` here — each app pins its toolchain in CI.
2. Match `edition = "2021"` in `rustfmt.toml` to the crate edition.
3. Run rustfmt with the same toolchain CI uses (not an older desktop-only `rust-version` pin).
4. After adoption, run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo deny check`.