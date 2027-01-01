/**
 * @param {string} pattern
 * @param {number} index
 */
function skipEscapeSequence(pattern, index) {
  return index + 2 < pattern.length ? index + 2 : index + 1;
}

/**
 * @param {string} pattern
 * @param {number} start
 * @returns {{ nextIndex: number, closedClass: boolean }}
 */
function scanCharClass(pattern, start) {
  let index = start;
  while (index < pattern.length) {
    const char = pattern[index];
    if (char === "\\") {
      index = skipEscapeSequence(pattern, index);
      continue;
    }
    if (char === "]") {
      return { nextIndex: index + 1, closedClass: true };
    }
    index += 1;
  }
  return { nextIndex: index, closedClass: false };
}

/**
 * Walks a regex source pattern and returns whether an alternation branch is empty.
 * Respects escapes and treats `|` inside `[...]` as literal.
 *
 * @param {string} pattern raw pattern text (after unwrapping the string literal, still with `\` escapes)
 */
export function hasEmptyRegexAlternation(pattern) {
  let index = 0;
  let inCharClass = false;
  /** @type {boolean} true at start or immediately after an unescaped `|` */
  let atBranchBoundary = true;

  while (index < pattern.length) {
    if (inCharClass) {
      const scanned = scanCharClass(pattern, index);
      index = scanned.nextIndex;
      inCharClass = !scanned.closedClass;
      atBranchBoundary = false;
      continue;
    }

    const char = pattern[index];
    if (char === "\\") {
      index = skipEscapeSequence(pattern, index);
      atBranchBoundary = false;
      continue;
    }
    if (char === "[") {
      inCharClass = true;
      index += 1;
      atBranchBoundary = false;
      continue;
    }
    if (char === "|") {
      if (atBranchBoundary) {
        return true;
      }
      atBranchBoundary = true;
      index += 1;
      continue;
    }

    atBranchBoundary = false;
    index += 1;
  }

  return atBranchBoundary;
}

/**
 * @param {string} raw ESLint Literal `raw` for a string (`"..."` or `'...'`)
 * @returns {string | undefined}
 */
export function patternFromStringLiteralRaw(raw) {
  if (raw.length < 2) {
    return undefined;
  }
  const quote = raw[0];
  if (quote !== '"' && quote !== "'") {
    return undefined;
  }
  if (raw[raw.length - 1] !== quote) {
    return undefined;
  }

  let body = "";
  for (let index = 1; index < raw.length - 1; index += 1) {
    const char = raw[index];
    if (char === "\\" && index + 1 < raw.length - 1) {
      body += raw[index];
      body += raw[index + 1];
      index += 1;
      continue;
    }
    body += char;
  }
  return body;
}