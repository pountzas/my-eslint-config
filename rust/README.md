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
| `scripts/check_clippy_allow_scope.py` | Optional CI script for blanket Clippy allows (see `ci-snippets.md`) |
| `ci-snippets.md` | Workflow fragments for `cargo fmt --check`, Clippy, optional blanket-allow checks, and `cargo-deny-action` |

Clippy groups and cherry-picked lints: [Clippy lints](https://doc.rust-lang.org/clippy/lints.html), [usage](https://doc.rust-lang.org/clippy/usage.html).

## Allow attributes

Strict Clippy in `lints.Cargo.toml` is intentional. When a lint fires, fix the code first; do not silence a whole module or file.

1. **Casts** — Prefer `TryFrom` / `try_into` and explicit bounds instead of `as` casts. Do not put `#[allow(clippy::cast_*)]` (or any cast lint allow) on a `mod` declaration or on a parent module; that exempts every future cast in the module, including on untrusted input.
2. **Scope** — Put `#[expect(lint, reason = "...")]` or `#[allow(lint, reason = "...")]` on the smallest item that needs it (one function, one statement, or one `match` arm). Always give a specific `reason` on both `expect` and `allow` so reviewers see why the lint stays suppressed.
3. **Crate roots** — Avoid `#![allow(...)]` on `lib.rs` / `main.rs` without a `reason`. In integration tests under `tests/`, a single reasoned header such as `#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic, reason = "...")]` is acceptable when the test crate genuinely needs those APIs.
4. **Tests** — `clippy.toml` already allows `unwrap` / `expect` / `panic` / `dbg` / `print` in `#[test]` code via `allow-*-in-tests`; you usually do not need extra allows in unit tests.

Optional CI that enforces module-level cast allows and unreasoned inner `allow` headers: [`ci-snippets.md`](ci-snippets.md#blanket-clippy-allows).

### `allow_attributes_without_reason`

Clippy’s [`allow_attributes_without_reason`](https://rust-lang.github.io/rust-clippy/master/index.html#allow_attributes_without_reason) lint denies any `#[allow]` / `#![allow]` without `reason = "..."`. Enabling it in `lints.Cargo.toml` would sync to all consumer repos via `scripts/sync_rust_templates.py`, so every app must be clean before rollout. This template does **not** enable it by default; use the CI snippet below first, then consider adding `allow_attributes_without_reason = "deny"` inside the marked `pountzas-shared-rust-lints` block after consumer follow-up.

## Consumer repos

Templates target these pountzas Rust apps:

- [pountzas/reach-Panel](https://github.com/pountzas/reach-Panel) — Tauri 2 crate in `src-tauri`
- [pountzas/PC-Temp](https://github.com/pountzas/PC-Temp) — Tauri 2 crate in `src-tauri`
- [pountzas/plix_tv](https://github.com/pountzas/plix_tv) — virtual workspace plus excluded `apps/desktop/src-tauri`

Each consumer issue copies these files, merges `[lints]` into the right `Cargo.toml`(s), places `clippy.toml`, `rustfmt.toml`, and `deny.toml` at the repo root (or `.cargo/` for deny), wires `ci-snippets.md` into CI, then fixes every lint violation.

## Sync

Cargo cannot inherit `[lints]` across repositories, and `rust/` is not published in the npm tarball. After the three apps have completed first adoption ([reach-Panel #439](https://github.com/pountzas/reach-Panel/issues/439), [PC-Temp #107](https://github.com/pountzas/PC-Temp/issues/107), [plix_tv #217](https://github.com/pountzas/plix_tv/issues/217)), copy template updates from this repo with the local script.

Consumer paths and manifest layout live in [`consumers.json`](consumers.json). Each adopted `Cargo.toml` keeps the shared lint tables inside a marked block only:

```toml
# BEGIN pountzas-shared-rust-lints
# Copied from pountzas/my-eslint-config rust/lints.Cargo.toml. App-specific
# [lints] keys go outside this block.
[lints.rust]
# ...

[lints.clippy]
# ...
# END pountzas-shared-rust-lints
```

Workspace roots use `[workspace.lints.rust]` and `[workspace.lints.clippy]` inside the same markers. App-specific `[lints]` keys stay outside the block. The script merges `clippy.toml` and `rustfmt.toml` keys from the template, keeps extra app keys, and updates `deny.toml` without overwriting `[licenses].allow`, `[graph].targets`, or `[advisories].ignore`. It does not copy `ci-snippets.md` or this README into apps.

**When a PR that touches `rust/` merges into `main`**, run on a machine with an existing `gh` login. The script discovers local checkouts only under `~/github`, `~/src`, `~/projects`, or `~/code`, using each repository's directory name (`reach-Panel`, `PC-Temp`, `plix_tv`). [`consumers.json`](consumers.json) does not configure checkout paths, and the CLI has no path override. Clones elsewhere show `skip: no local checkout`.

```bash
python3 scripts/sync_rust_templates.py --dry-run
python3 scripts/sync_rust_templates.py --open-pr
```

Write mode requires a clean consumer working tree; the script stages only the planned template files.

`--dry-run` prints `same` or `differ` per repo. `--open-pr` opens one PR per consumer on that app's `dev` branch when templates differ; it does not fix new Clippy or rustfmt violations (that is a separate Windows session on the sync branch). If a repo is still missing the marked block, the script prints the first-adoption issue and skips that repo.

Write mode and `--open-pr` require `gh auth status` to succeed. The script does not read credential files or print tokens.

## Agent checklist

1. Copy the file set; do not add a shared `rust-toolchain.toml` here — each app pins its toolchain in CI.
2. Match `edition = "2021"` in `rustfmt.toml` to the crate edition.
3. Run rustfmt with the same toolchain CI uses (not an older desktop-only `rust-version` pin).
4. After adoption, run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo deny check`.