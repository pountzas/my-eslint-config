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
    const char = pattern[index];
    if (inCharClass) {
      if (char === "\\" && index + 1 < pattern.length) {
        index += 2;
        continue;
      }
      if (char === "]") {
        inCharClass = false;
      }
      index += 1;
      continue;
    }
    if (char === "\\" && index + 1 < pattern.length) {
      index += 2;
      atBranchBoundary = false;
      continue;
    }
    if (char === "[") {
      inCharClass = true;
      atBranchBoundary = false;
      index += 1;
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