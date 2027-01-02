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
 * @param {string} pattern
 * @param {number} index
 */
function isLookaroundPrefix(pattern, index) {
  return pattern[index] === "=" || pattern[index] === "!";
}

/**
 * @param {string} pattern
 * @param {number} openParenIndex index of `(`
 * @returns {number} index of first character inside the group
 */
function indexAfterGroupOpen(pattern, openParenIndex) {
  let index = openParenIndex + 1;
  if (pattern[index] !== "?") {
    return index;
  }
  index += 1;
  if (pattern[index] === ":" || isLookaroundPrefix(pattern, index)) {
    return index + 1;
  }
  if (pattern[index] !== "<") {
    return index;
  }
  if (isLookaroundPrefix(pattern, index + 1)) {
    return index + 2;
  }
  index += 1;
  while (index < pattern.length && pattern[index] !== ">") {
    if (pattern[index] === "\\") {
      index = skipEscapeSequence(pattern, index);
      continue;
    }
    index += 1;
  }
  return index + 1;
}

/**
 * Walks a regex source pattern and returns whether an alternation branch is empty.
 * Respects escapes and treats `|` inside `[...]` as literal.
 *
 * @param {string} pattern cooked RegExp source from a string literal's `value`
 */
export function hasEmptyRegexAlternation(pattern) {
  if (pattern.length === 0) {
    return false;
  }

  /** @type {{ atBranchStart: boolean, sawAlternation: boolean }[]} */
  const levels = [{ atBranchStart: true, sawAlternation: false }];
  let index = 0;
  let inCharClass = false;

  while (index < pattern.length) {
    if (inCharClass) {
      const scanned = scanCharClass(pattern, index);
      index = scanned.nextIndex;
      inCharClass = !scanned.closedClass;
      levels[levels.length - 1].atBranchStart = false;
      continue;
    }

    const char = pattern[index];
    if (char === "\\") {
      index = skipEscapeSequence(pattern, index);
      levels[levels.length - 1].atBranchStart = false;
      continue;
    }
    if (char === "[") {
      inCharClass = true;
      index += 1;
      levels[levels.length - 1].atBranchStart = false;
      continue;
    }
    if (char === "(") {
      levels.push({ atBranchStart: true, sawAlternation: false });
      index = indexAfterGroupOpen(pattern, index);
      continue;
    }
    if (char === ")") {
      const current = levels[levels.length - 1];
      if (
        levels.length > 1 &&
        current.sawAlternation &&
        current.atBranchStart
      ) {
        return true;
      }
      levels.pop();
      if (levels.length === 0) {
        levels.push({ atBranchStart: false, sawAlternation: false });
      } else {
        levels[levels.length - 1].atBranchStart = false;
      }
      index += 1;
      continue;
    }
    if (char === "|") {
      const current = levels[levels.length - 1];
      if (current.atBranchStart) {
        return true;
      }
      current.sawAlternation = true;
      current.atBranchStart = true;
      index += 1;
      continue;
    }

    levels[levels.length - 1].atBranchStart = false;
    index += 1;
  }

  const top = levels[levels.length - 1];
  return top.sawAlternation && top.atBranchStart;
}