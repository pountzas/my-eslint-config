#!/usr/bin/env python3
"""CI guard: module-level cast allows and unreasoned inner allow attributes."""
from __future__ import annotations

import re
import sys
from pathlib import Path

CAST_LINT = re.compile(r"clippy\s*::\s*cast_", re.IGNORECASE)
SUPPRESSION_ATTR = re.compile(r"#\s*\[\s*(allow|expect)\s*\(", re.IGNORECASE)
INNER_ALLOW_START = re.compile(r"^\s*#!\s*\[\s*allow\b", re.IGNORECASE)
MOD_IN_TAIL = re.compile(r"^(pub(\s*\([^)]*\))?\s+)?mod\s+", re.IGNORECASE)
MOD_LINE = re.compile(r"^\s*(pub(\s*\([^)]*\))?\s+)?mod\s+", re.IGNORECASE)
PUB_ONLY = re.compile(r"^\s*pub(\s*\([^)]*\))?\s*$", re.IGNORECASE)
REASON = re.compile(r"\breason\s*=")
ITEM_ATTR_PREFIX = re.compile(r"^\s*#\[(?!\!)")


def _blank_char(char: str) -> str:
    return "\n" if char == "\n" else " "


def _consume_quoted(source: str, start: int, quote: str) -> tuple[str, int]:
    """Mask a quoted literal, keeping the quotes and any newlines."""
    out = [quote]
    i = start + 1
    length = len(source)
    while i < length:
        char = source[i]
        if char == "\\" and i + 1 < length:
            out.append(" ")
            out.append(_blank_char(source[i + 1]))
            i += 2
            continue
        if char == quote:
            out.append(quote)
            return "".join(out), i + 1
        out.append(_blank_char(char))
        i += 1
    return "".join(out), i


def _raw_string_open(source: str, start: int) -> tuple[int, int] | None:
    """Return ``(hash_count, content_start)`` when a raw string opens at ``start``."""
    i = start
    if source[i] in "bB" and i + 1 < len(source) and source[i + 1] in "rR":
        i += 1
    if i >= len(source) or source[i] not in "rR":
        return None
    i += 1
    hash_count = 0
    while i < len(source) and source[i] == "#":
        hash_count += 1
        i += 1
    if i < len(source) and source[i] == '"':
        return hash_count, i + 1
    return None


def strip_comments_and_strings(source: str) -> str:
    """Return ``source`` with comments and string contents blanked for token matching."""
    out: list[str] = []
    i = 0
    length = len(source)
    while i < length:
        two = source[i : i + 2]
        if two == "//":
            while i < length and source[i] != "\n":
                out.append(" ")
                i += 1
            continue
        if two == "/*":
            i += 2
            depth = 1
            while i < length and depth:
                if source[i : i + 2] == "/*":
                    out.extend([" ", " "])
                    i += 2
                    depth += 1
                    continue
                if source[i : i + 2] == "*/":
                    out.extend([" ", " "])
                    i += 2
                    depth -= 1
                    continue
                out.append(_blank_char(source[i]))
                i += 1
            continue
        raw_open = _raw_string_open(source, i)
        if raw_open is not None:
            hash_count, content_start = raw_open
            out.append(source[i : content_start])
            i = content_start
            closer = '"' + ("#" * hash_count)
            while i < length:
                if source[i : i + len(closer)] == closer:
                    out.append(closer)
                    i += len(closer)
                    break
                out.append(_blank_char(source[i]))
                i += 1
            continue
        if source[i] == '"':
            masked, i = _consume_quoted(source, i, '"')
            out.append(masked)
            continue
        if source[i] == "'" and i + 1 < length:
            nxt = source[i + 1]
            if nxt == "\\" or (i + 2 < length and source[i + 2] == "'"):
                masked, i = _consume_quoted(source, i, "'")
                out.append(masked)
                continue
        out.append(source[i])
        i += 1
    return "".join(out)


def lines_code_view(lines: list[str]) -> list[str]:
    code_lines = strip_comments_and_strings("\n".join(lines)).split("\n")
    if len(code_lines) < len(lines):
        code_lines.extend([""] * (len(lines) - len(code_lines)))
    return code_lines[: len(lines)]


def consume_bracketed(lines: list[str], code_lines: list[str], start: int) -> tuple[str, int]:
    r"""Consume a `#[...]` or `#![...]` attribute starting at ``start`` (may span lines)."""
    parts: list[str] = []
    depth = 0
    opened = False
    i = start
    while i < len(lines):
        parts.append(lines[i])
        for ch in code_lines[i]:
            if ch == "[":
                depth += 1
                opened = True
            elif ch == "]":
                depth -= 1
        if opened and depth <= 0:
            return "\n".join(parts), i + 1
        i += 1
    return "\n".join(parts), i


def tail_after_attr_close(line: str, code_line: str) -> str:
    if "]" not in code_line:
        return ""
    idx = code_line.rfind("]")
    return line[idx + 1 :].strip()


def without_reason_literals(cleaned: str) -> str:
    return re.sub(
        r'reason\s*=\s*"(?:\\.|[^"\\])*"',
        'reason = ""',
        cleaned,
        flags=re.IGNORECASE,
    )


def is_cast_suppression_attr(attr: str) -> bool:
    cleaned = strip_comments_and_strings(attr)
    if not SUPPRESSION_ATTR.search(cleaned):
        return False
    return bool(CAST_LINT.search(without_reason_literals(cleaned)))


def next_significant_index(code_lines: list[str], start: int) -> int:
    i = start
    while i < len(code_lines) and not code_lines[i].strip():
        i += 1
    return i


def mod_item_at(code_lines: list[str], start: int) -> tuple[bool, int]:
    """Return whether a `mod` item begins at/after ``start`` and the next index after it."""
    if start > 0:
        prev = start - 1
        tail = tail_after_attr_close(code_lines[prev], code_lines[prev])
        if MOD_IN_TAIL.match(tail):
            return True, next_significant_index(code_lines, start)
    i = next_significant_index(code_lines, start)
    if i >= len(code_lines):
        return False, i
    while i < len(code_lines):
        if not code_lines[i].strip():
            i += 1
            continue
        if MOD_LINE.match(code_lines[i]):
            return True, i + 1
        if PUB_ONLY.match(code_lines[i]):
            i += 1
            continue
        return False, i + 1
    return False, i


def scan_lib_main_cast_before_mod(lines: list[str], path: Path) -> list[str]:
    if path.name not in ("lib.rs", "main.rs"):
        return []

    code_lines = lines_code_view(lines)
    errors: list[str] = []
    i = 0
    while i < len(lines):
        i = next_significant_index(code_lines, i)
        if i >= len(lines):
            break

        attr_starts: list[int] = []
        attrs: list[str] = []
        if ITEM_ATTR_PREFIX.match(code_lines[i]):
            while i < len(lines) and ITEM_ATTR_PREFIX.match(code_lines[i]):
                attr_starts.append(i)
                attr, i = consume_bracketed(lines, code_lines, i)
                attrs.append(attr)
                i = next_significant_index(code_lines, i)
        elif code_lines[i].lstrip().startswith("#["):
            attr_starts.append(i)
            attr, i = consume_bracketed(lines, code_lines, i)
            attrs.append(attr)

        is_mod, next_i = mod_item_at(code_lines, i)
        if attrs and is_mod:
            for idx, attr in enumerate(attrs):
                if is_cast_suppression_attr(attr):
                    errors.append(
                        f"{path}:{attr_starts[idx] + 1}: cast lint allow/expect must not apply to the following `mod`"
                    )
                    break
            i = next_i
            continue

        if attrs:
            continue
        i += 1

    return errors


def inner_allow_has_reason(block: str) -> bool:
    """True when ``reason =`` appears inside the attribute (comments/strings stripped)."""
    return bool(REASON.search(strip_comments_and_strings(block)))


def inner_allow_blocks(lines: list[str], code_lines: list[str]) -> list[tuple[int, str]]:
    blocks: list[tuple[int, str]] = []
    i = 0
    while i < len(lines):
        if not INNER_ALLOW_START.match(code_lines[i]):
            i += 1
            continue
        start = i
        block, i = consume_bracketed(lines, code_lines, start)
        blocks.append((start + 1, block))
    return blocks


def scan_inner_allows(
    lines: list[str], path: Path, rel_parts: tuple[str, ...]
) -> list[str]:
    if "tests" in rel_parts:
        return []

    code_lines = lines_code_view(lines)
    errors: list[str] = []
    for line_no, block in inner_allow_blocks(lines, code_lines):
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


def validate_roots(roots: list[Path]) -> list[str]:
    errors: list[str] = []
    for root in roots:
        if not root.exists():
            errors.append(f"scan root does not exist: {root}")
        elif not root.is_dir():
            errors.append(f"scan root is not a directory: {root}")
    return errors


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    roots = [Path(p) for p in args] or [Path(".")]
    root_errors = validate_roots(roots)
    if root_errors:
        for msg in root_errors:
            print(msg, file=sys.stderr)
        return 1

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