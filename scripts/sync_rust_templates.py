#!/usr/bin/env python3
"""Copy rust/ lint templates into consumer repos (local run, optional gh PRs)."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

MARKER_BEGIN = "# BEGIN pountzas-shared-rust-lints"
MARKER_END = "# END pountzas-shared-rust-lints"

LintsKind = Literal["package", "workspace"]

BLOCK_HEADER = """# BEGIN pountzas-shared-rust-lints
# Copied from pountzas/my-eslint-config rust/lints.Cargo.toml. App-specific
# [lints] keys go outside this block.
"""

TEMPLATE_FILES = ("clippy.toml", "rustfmt.toml", "deny.toml")


@dataclass
class FileChange:
    relative_path: str
    before: str
    after: str

    @property
    def changed(self) -> bool:
        return self.before != self.after


@dataclass
class ConsumerSyncPlan:
    repo: str = ""
    status: Literal["same", "differ", "waiting_first_adoption", "error"] = "same"
    messages: list[str] = field(default_factory=list)
    file_changes: list[FileChange] = field(default_factory=list)
    consumer_root: Path | None = None
    config_dir: str = ""
    template_dir: Path | None = None
    manifests: list[dict[str, str]] = field(default_factory=list)
    workspace_members_lints_workspace: list[str] = field(default_factory=list)
    first_adoption_issue: int = 0


def repo_root() -> Path:
    return Path(__file__).resolve().parents[1]


def load_consumers(path: Path) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return list(data["consumers"])


def has_marked_lints_block(cargo_text: str) -> bool:
    return MARKER_BEGIN in cargo_text and MARKER_END in cargo_text


def _table_prefix(lints_kind: LintsKind) -> str:
    return "workspace.lints" if lints_kind == "workspace" else "lints"


def _extract_template_tables(
    lints_template_path: Path, lints_kind: LintsKind
) -> tuple[str, str]:
    text = lints_template_path.read_text(encoding="utf-8")
    prefix = _table_prefix(lints_kind)
    rust_header = f"[{prefix}.rust]"
    clippy_header = f"[{prefix}.clippy]"
    rust_body = _slice_toml_section(text, rust_header, clippy_header)
    end_headers = (
        ["[workspace.lints.clippy]", "[lints.", "# ---"]
        if lints_kind == "workspace"
        else ["[workspace.lints", "# ---", "\n# ["]
    )
    clippy_body = _slice_toml_section(text, clippy_header, *end_headers)
    return rust_body.strip(), clippy_body.strip()


def _slice_toml_section(text: str, start_header: str, *stop_headers: str) -> str:
    lines = text.splitlines()
    collecting = False
    collected: list[str] = []
    for line in lines:
        stripped = line.strip()
        if stripped.startswith("#") and not collecting:
            continue
        if stripped == start_header:
            collecting = True
            collected.append(line)
            continue
        if collecting:
            if any(stripped.startswith(h) for h in stop_headers if stripped):
                break
            if stripped.startswith("[") and stripped != start_header:
                break
            collected.append(line)
    return "\n".join(collected)


def build_marked_lints_block(lints_template_path: Path, *, lints_kind: LintsKind) -> str:
    rust_section, clippy_section = _extract_template_tables(lints_template_path, lints_kind)
    return (
        BLOCK_HEADER
        + rust_section
        + "\n\n"
        + clippy_section
        + "\n"
        + MARKER_END
        + "\n"
    )


def replace_marked_block(cargo_text: str, new_block: str) -> str:
    pattern = re.compile(
        rf"{re.escape(MARKER_BEGIN)}.*?{re.escape(MARKER_END)}",
        re.DOTALL,
    )
    if not pattern.search(cargo_text):
        raise ValueError("marked lints block not found")
    return pattern.sub(new_block.rstrip("\n"), cargo_text)


def _read_toml(path: Path) -> dict[str, Any]:
    return tomllib.loads(path.read_text(encoding="utf-8"))


def merge_flat_toml(
    consumer: dict[str, Any],
    template: dict[str, Any],
    *,
    preserve_keys: set[str],
) -> tuple[dict[str, Any], bool]:
    merged = dict(consumer)
    changed = False
    for key, value in template.items():
        if key in preserve_keys and key in merged and merged[key] == value:
            continue
        if key in preserve_keys and key in merged:
            continue
        if merged.get(key) != value:
            merged[key] = value
            changed = True
    for key, value in consumer.items():
        if key not in merged:
            merged[key] = value
    return merged, changed


def _format_toml_value(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        return repr(value)
    if isinstance(value, str):
        return json.dumps(value)
    if isinstance(value, list):
        inner = ", ".join(_format_toml_value(v) for v in value)
        return f"[{inner}]"
    raise TypeError(f"unsupported TOML value: {type(value)!r}")


def _write_flat_toml(data: dict[str, Any], template_order: list[str]) -> str:
    keys = list(template_order) + [k for k in data if k not in template_order]
    seen: set[str] = set()
    lines: list[str] = []
    for key in keys:
        if key in seen or key not in data:
            continue
        seen.add(key)
        lines.append(f"{key} = {_format_toml_value(data[key])}")
    return "\n".join(lines) + "\n"


def _deep_copy(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _deep_copy(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_deep_copy(v) for v in value]
    return value


def merge_deny_toml(consumer_path: Path, template_path: Path) -> tuple[str, bool]:
    consumer = _read_toml(consumer_path)
    template = _read_toml(template_path)
    merged = _deep_copy(template)
    protected: list[tuple[str, str]] = [
        ("licenses", "allow"),
        ("graph", "targets"),
        ("advisories", "ignore"),
    ]
    for section, key in protected:
        if section in consumer and key in consumer[section]:
            merged.setdefault(section, {})[key] = _deep_copy(consumer[section][key])
    changed = _write_deny_toml(consumer) != _write_deny_toml(merged)
    return _write_deny_toml(merged), changed


def _write_deny_toml(data: dict[str, Any]) -> str:
    sections_order = ["graph", "advisories", "licenses", "bans", "sources"]
    lines: list[str] = []
    for section in sections_order:
        if section not in data:
            continue
        if lines:
            lines.append("")
        lines.append(f"[{section}]")
        table = data[section]
        for key, value in table.items():
            lines.append(f"{key} = {_format_toml_value(value)}")
    for section, table in data.items():
        if section in sections_order:
            continue
        if lines:
            lines.append("")
        lines.append(f"[{section}]")
        for key, value in table.items():
            lines.append(f"{key} = {_format_toml_value(value)}")
    return "\n".join(lines) + "\n"


def _config_path(consumer_root: Path, config_dir: str, filename: str) -> Path:
    if config_dir:
        return consumer_root / config_dir / filename
    return consumer_root / filename


def _ensure_workspace_member_lints(
    consumer_root: Path, member_manifest: str, existing: str
) -> tuple[str, bool]:
    if "[lints]" in existing and "workspace = true" in existing:
        return existing, False
    addition = "\n[lints]\nworkspace = true\n"
    return existing.rstrip() + addition, True


def _planned_manifest_change(
    consumer_root: Path,
    template_dir: Path,
    manifest_rel: str,
    lints_kind: LintsKind,
) -> FileChange | None:
    manifest_path = consumer_root / manifest_rel
    before = manifest_path.read_text(encoding="utf-8")
    if not has_marked_lints_block(before):
        return None
    new_block = build_marked_lints_block(
        template_dir / "lints.Cargo.toml", lints_kind=lints_kind
    )
    after = replace_marked_block(before, new_block)
    return FileChange(manifest_rel, before, after)


def plan_consumer_sync(
    *,
    consumer_root: Path,
    config_dir: str,
    template_dir: Path,
    manifests: list[dict[str, str]],
    first_adoption_issue: int,
    repo: str = "",
    workspace_members_lints_workspace: list[str] | None = None,
) -> ConsumerSyncPlan:
    plan = ConsumerSyncPlan(
        repo=repo,
        consumer_root=consumer_root,
        config_dir=config_dir,
        template_dir=template_dir,
        manifests=manifests,
        workspace_members_lints_workspace=list(workspace_members_lints_workspace or []),
        first_adoption_issue=first_adoption_issue,
    )
    for manifest in manifests:
        manifest_path = consumer_root / manifest["path"]
        if not manifest_path.is_file():
            plan.status = "error"
            plan.messages.append(f"missing manifest: {manifest['path']}")
            return plan
        cargo_text = manifest_path.read_text(encoding="utf-8")
        if not has_marked_lints_block(cargo_text):
            plan.status = "waiting_first_adoption"
            plan.messages.append(
                f"waiting on first adoption: "
                f"https://github.com/{repo.split('/', 1)[0] if '/' in repo else 'pountzas'}/"
                f"{repo.split('/')[-1] if repo else 'consumer'}#issues/"
                f"{first_adoption_issue}"
                if repo
                else f"waiting on first adoption issue #{first_adoption_issue}"
            )
            return plan

    file_changes: list[FileChange] = []

    for manifest in manifests:
        change = _planned_manifest_change(
            consumer_root,
            template_dir,
            manifest["path"],
            manifest["lints_kind"],  # type: ignore[arg-type]
        )
        if change:
            file_changes.append(change)

    for member in plan.workspace_members_lints_workspace:
        member_path = consumer_root / member
        if not member_path.is_file():
            continue
        before = member_path.read_text(encoding="utf-8")
        after, changed = _ensure_workspace_member_lints(consumer_root, member, before)
        if changed:
            file_changes.append(FileChange(member, before, after))

    for name in TEMPLATE_FILES:
        consumer_file = _config_path(consumer_root, config_dir, name)
        template_file = template_dir / name
        if not consumer_file.is_file() or not template_file.is_file():
            continue
        before = consumer_file.read_text(encoding="utf-8")
        if name == "deny.toml":
            after, _ = merge_deny_toml(consumer_file, template_file)
        else:
            consumer_data = _read_toml(consumer_file)
            template_data = _read_toml(template_file)
            preserve = {"edition", "style_edition"} if name == "rustfmt.toml" else set()
            merged, _ = merge_flat_toml(consumer_data, template_data, preserve_keys=preserve)
            after = _write_flat_toml(merged, list(template_data.keys()))
        file_changes.append(FileChange(str(consumer_file.relative_to(consumer_root)), before, after))

    plan.file_changes = file_changes
    if any(change.changed for change in file_changes):
        plan.status = "differ"
    else:
        plan.status = "same"
    return plan


def apply_consumer_sync(plan: ConsumerSyncPlan, *, dry_run: bool) -> None:
    if plan.status == "waiting_first_adoption":
        return
    if plan.consumer_root is None:
        return
    for change in plan.file_changes:
        if not change.changed:
            continue
        target = plan.consumer_root / change.relative_path
        if dry_run:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(change.after, encoding="utf-8", newline="\n")


def compare_consumer(
    *,
    consumer_root: Path,
    config_dir: str,
    template_dir: Path,
    manifests: list[dict[str, str]],
    first_adoption_issue: int,
    repo: str = "",
    workspace_members_lints_workspace: list[str] | None = None,
) -> dict[str, Any]:
    plan = plan_consumer_sync(
        consumer_root=consumer_root,
        config_dir=config_dir,
        template_dir=template_dir,
        manifests=manifests,
        first_adoption_issue=first_adoption_issue,
        repo=repo,
        workspace_members_lints_workspace=workspace_members_lints_workspace,
    )
    return {
        "status": plan.status,
        "messages": plan.messages,
        "files": [c.relative_path for c in plan.file_changes if c.changed],
    }


def _default_consumer_roots() -> dict[str, Path]:
    """Map repo slug to sibling checkout under the parent's github folder."""
    home = Path.home()
    candidates = [
        home / "github",
        home / "src",
        home / "projects",
        home / "code",
    ]
    roots: dict[str, Path] = {}
    for entry in load_consumers(repo_root() / "rust" / "consumers.json"):
        slug = entry["repo"].split("/", 1)[1]
        for base in candidates:
            path = base / slug
            if path.is_dir():
                roots[entry["repo"]] = path
                break
    return roots


def _run_gh_auth_ok() -> bool:
    try:
        proc = subprocess.run(
            ["gh", "auth", "status"],
            capture_output=True,
            text=True,
            check=False,
        )
    except FileNotFoundError:
        return False
    return proc.returncode == 0


def _template_main_sha() -> str:
    proc = subprocess.run(
        ["git", "rev-parse", "origin/main"],
        cwd=repo_root(),
        capture_output=True,
        text=True,
        check=True,
    )
    return proc.stdout.strip()


def _open_consumer_pr(
    entry: dict[str, Any],
    consumer_path: Path,
    plan: ConsumerSyncPlan,
    template_sha: str,
) -> str | None:
    slug = entry["repo"]
    branch = f"sync/rust-templates-{template_sha[:8]}"
    pr_base = entry.get("pr_base", "dev")

    subprocess.run(
        ["git", "fetch", "origin", pr_base],
        cwd=consumer_path,
        check=True,
    )
    subprocess.run(
        ["git", "checkout", "-B", branch, f"origin/{pr_base}"],
        cwd=consumer_path,
        check=True,
    )
    apply_consumer_sync(plan, dry_run=False)
    subprocess.run(["git", "add", "-A"], cwd=consumer_path, check=True)
    diff = subprocess.run(
        ["git", "diff", "--cached", "--quiet"],
        cwd=consumer_path,
        check=False,
    )
    if diff.returncode == 0:
        return None

    subprocess.run(
        ["git", "commit", "-m", f"chore: sync rust lint templates from my-eslint-config @ {template_sha[:8]}"],
        cwd=consumer_path,
        check=True,
    )
    subprocess.run(
        ["git", "push", "-u", "origin", branch],
        cwd=consumer_path,
        check=True,
    )
    changed_files = [c.relative_path for c in plan.file_changes if c.changed]
    body = (
        f"Sync rust lint templates from pountzas/my-eslint-config `main` @ `{template_sha}`.\n\n"
        f"Files updated:\n"
        + "\n".join(f"- `{path}`" for path in changed_files)
    )
    proc = subprocess.run(
        [
            "gh",
            "pr",
            "create",
            "--repo",
            slug,
            "--base",
            pr_base,
            "--head",
            branch,
            "--title",
            "chore: sync rust lint templates",
            "--body",
            body,
        ],
        cwd=consumer_path,
        capture_output=True,
        text=True,
        check=True,
    )
    return proc.stdout.strip()


def run_sync(*, dry_run: bool, open_pr: bool, consumer_roots: dict[str, Path] | None) -> int:
    template_dir = repo_root() / "rust"
    consumers_path = template_dir / "consumers.json"
    entries = load_consumers(consumers_path)
    roots = consumer_roots if consumer_roots is not None else _default_consumer_roots()

    if open_pr and not dry_run and not _run_gh_auth_ok():
        print("gh is not logged in; run `gh auth login` and retry.", file=sys.stderr)
        return 1

    template_sha = _template_main_sha()
    exit_code = 0

    for entry in entries:
        repo = entry["repo"]
        print(f"=== {repo} ===")
        consumer_path = roots.get(repo)
        if consumer_path is None:
            print(f"skip: no local checkout for {repo}")
            continue
        plan = plan_consumer_sync(
            consumer_root=consumer_path,
            config_dir=entry.get("config_dir", ""),
            template_dir=template_dir,
            manifests=entry["manifests"],
            first_adoption_issue=int(entry["first_adoption_issue"]),
            repo=repo,
            workspace_members_lints_workspace=entry.get(
                "workspace_members_lints_workspace", []
            ),
        )
        if plan.status == "waiting_first_adoption":
            issue = entry["first_adoption_issue"]
            issue_repo = repo
            print(
                f"waiting on first adoption: https://github.com/{issue_repo}/issues/{issue}"
            )
            continue
        if plan.status == "error":
            exit_code = 1
            for msg in plan.messages:
                print(msg, file=sys.stderr)
            continue

        status_label = "same" if plan.status == "same" else "differ"
        changed = [c.relative_path for c in plan.file_changes if c.changed]
        print(f"status: {status_label}")
        if changed:
            print("changed files:")
            for path in changed:
                print(f"  - {path}")

        if dry_run:
            continue

        if open_pr:
            if plan.status != "differ":
                continue
            try:
                url = _open_consumer_pr(entry, consumer_path, plan, template_sha)
            except subprocess.CalledProcessError as exc:
                print(f"failed to open PR for {repo}: {exc}", file=sys.stderr)
                exit_code = 1
                continue
            if url:
                print(f"opened PR: {url}")
        else:
            apply_consumer_sync(plan, dry_run=False)

    return exit_code


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print same/differ per repo without writing files.",
    )
    parser.add_argument(
        "--open-pr",
        action="store_true",
        help="Open PRs in consumer repos (requires gh login and local checkouts).",
    )
    args = parser.parse_args(argv)

    if args.open_pr and args.dry_run:
        print("Use --dry-run alone, or --open-pr alone for write mode.", file=sys.stderr)
        return 2

    if not args.dry_run and not args.open_pr:
        print("Pass --dry-run or --open-pr.", file=sys.stderr)
        return 2

    return run_sync(dry_run=args.dry_run, open_pr=args.open_pr, consumer_roots=None)


if __name__ == "__main__":
    raise SystemExit(main())