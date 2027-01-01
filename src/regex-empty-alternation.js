/**
 * @param {string} pattern
 * @param {number} index
 */
function skipEscapeSequence(pattern, index) {
  return Math.min(index + 2, pattern.length);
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
 * @param {string} pattern cooked RegExp source from a string literal's `value`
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