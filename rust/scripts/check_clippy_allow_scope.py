#!/usr/bin/env python3
"""CI guard: module-level cast allows and unreasoned inner allow attributes."""
from __future__ import annotations

import re
import sys
from pathlib import Path

CAST_LINT = re.compile(r"clippy::cast_", re.IGNORECASE)
SUPPRESSION_ATTR = re.compile(r"#\s*\[\s*(allow|expect)\s*\(", re.IGNORECASE)
INNER_ALLOW_START = re.compile(r"^\s*#!\s*\[\s*allow\s*\(", re.IGNORECASE)
MOD_LINE = re.compile(r"^\s*(pub(\s*\([^)]*\))?\s+)?mod\s+", re.IGNORECASE)
REASON = re.compile(r"\breason\s*=")
ITEM_ATTR_START = re.compile(r"^\s*#\[(?!\!)")


def code_portion(line: str) -> str:
    """Strip end-of-line // comments (respect string literals) for bracket parsing."""
    out: list[str] = []
    i = 0
    while i < len(line):
        ch = line[i]
        if ch in "\"'":
            quote = ch
            out.append(ch)
            i += 1
            while i < len(line):
                if line[i] == "\\" and i + 1 < len(line):
                    out.append(line[i : i + 2])
                    i += 2
                    continue
                out.append(line[i])
                if line[i] == quote:
                    i += 1
                    break
                i += 1
            continue
        if ch == "/" and i + 1 < len(line) and line[i + 1] == "/":
            break
        out.append(ch)
        i += 1
    return "".join(out)


def consume_bracketed(lines: list[str], start: int) -> tuple[str, int]:
    r"""Consume a `#[...]` or `#![...]` attribute starting at ``start`` (may span lines)."""
    parts: list[str] = []
    depth = 0
    opened = False
    i = start
    while i < len(lines):
        parts.append(lines[i])
        for ch in code_portion(lines[i]):
            if ch == "[":
                depth += 1
                opened = True
            elif ch == "]":
                depth -= 1
        if opened and depth <= 0:
            return "\n".join(parts), i + 1
        i += 1
    return "\n".join(parts), i


def is_cast_suppression_attr(attr: str) -> bool:
    if not SUPPRESSION_ATTR.search(attr):
        return False
    return bool(CAST_LINT.search(attr))


def is_blank_or_comment(line: str) -> bool:
    stripped = line.strip()
    return not stripped or stripped.startswith("//")


def scan_lib_main_cast_before_mod(lines: list[str], path: Path) -> list[str]:
    if path.name not in ("lib.rs", "main.rs"):
        return []

    errors: list[str] = []
    i = 0
    while i < len(lines):
        while i < len(lines) and is_blank_or_comment(lines[i]):
            i += 1
        if i >= len(lines):
            break

        attr_starts: list[int] = []
        attrs: list[str] = []
        while i < len(lines) and ITEM_ATTR_START.match(lines[i]):
            attr_starts.append(i)
            attr, i = consume_bracketed(lines, i)
            attrs.append(attr)
            while i < len(lines) and is_blank_or_comment(lines[i]):
                i += 1

        if i < len(lines) and MOD_LINE.match(lines[i]):
            for idx, attr in enumerate(attrs):
                if is_cast_suppression_attr(attr):
                    errors.append(
                        f"{path}:{attr_starts[idx] + 1}: cast lint allow/expect must not apply to the following `mod`"
                    )
                    break
            i += 1
            continue

        if attrs:
            continue
        i += 1

    return errors


def inner_allow_has_reason(block: str) -> bool:
    """True when ``reason =`` appears inside the attribute (``//`` stripped per line)."""
    code_text = "\n".join(code_portion(line) for line in block.splitlines())
    return bool(REASON.search(code_text))


def inner_allow_blocks(lines: list[str]) -> list[tuple[int, str]]:
    blocks: list[tuple[int, str]] = []
    i = 0
    while i < len(lines):
        if not INNER_ALLOW_START.match(lines[i]):
            i += 1
            continue
        start = i
        block, i = consume_bracketed(lines, start)
        blocks.append((start + 1, block))
    return blocks


def scan_inner_allows(
    lines: list[str], path: Path, rel_parts: tuple[str, ...]
) -> list[str]:
    if "tests" in rel_parts:
        return []

    errors: list[str] = []
    for line_no, block in inner_allow_blocks(lines):
        if not inner_allow_has_reason(block):
            errors.append(f"{path}:{line_no}: unreasoned #![allow(...)] in non-test source")
    return errors


def scan_file(path: Path, rel_parts: tuple[str, ...]) -> list[str]:
    lines = path.read_text(encoding="utf-8").splitlines()
    errors: list[str] = []
    errors.extend(scan_lib_main_cast_before_mod(lines, path))
    errors.extend(scan_inner_allows(lines, path, rel_parts))
    return errors


def iter_rust_sources(root: Path) -> list[tuple[Path, tuple[str, ...]]]:
    root = root.resolve()
    out: list[tuple[Path, tuple[str, ...]]] = []
    for path in sorted(root.rglob("*.rs")):
        rel_parts = path.relative_to(root).parts
        if "target" in rel_parts:
            continue
        out.append((path, rel_parts))
    return out


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    roots = [Path(p) for p in args] or [Path(".")]
    errors: list[str] = []
    for root in roots:
        for path, rel_parts in iter_rust_sources(root.resolve()):
            errors.extend(scan_file(path, rel_parts))

    if errors:
        for msg in errors:
            print(msg, file=sys.stderr)
        return 1
    print("check_clippy_allow_scope: ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())