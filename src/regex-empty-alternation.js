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
 * @param {number} openParenIndex index of `(`
 * @returns {number} index of first character inside the group
 */
function indexAfterGroupOpen(pattern, openParenIndex) {
  let index = openParenIndex + 1;
  if (pattern[index] === "?") {
    index += 1;
    if (pattern[index] === ":" || pattern[index] === "=" || pattern[index] === "!") {
      return index + 1;
    }
    if (pattern[index] === "<") {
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
  }
  return index;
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

  /** @type {boolean[]} */
  const branchStarts = [true];
  let index = 0;
  let inCharClass = false;

  while (index < pattern.length) {
    if (inCharClass) {
      const scanned = scanCharClass(pattern, index);
      index = scanned.nextIndex;
      inCharClass = !scanned.closedClass;
      const current = branchStarts.length - 1;
      branchStarts[current] = false;
      continue;
    }

    const char = pattern[index];
    if (char === "\\") {
      index = skipEscapeSequence(pattern, index);
      branchStarts[branchStarts.length - 1] = false;
      continue;
    }
    if (char === "[") {
      inCharClass = true;
      index += 1;
      branchStarts[branchStarts.length - 1] = false;
      continue;
    }
    if (char === "(") {
      branchStarts.push(true);
      index = indexAfterGroupOpen(pattern, index);
      continue;
    }
    if (char === ")") {
      const current = branchStarts.length - 1;
      if (current > 0 && branchStarts[current]) {
        return true;
      }
      branchStarts.pop();
      if (branchStarts.length === 0) {
        branchStarts.push(false);
      } else {
        branchStarts[branchStarts.length - 1] = false;
      }
      index += 1;
      continue;
    }
    if (char === "|") {
      const current = branchStarts.length - 1;
      if (branchStarts[current]) {
        return true;
      }
      branchStarts[current] = true;
      index += 1;
      continue;
    }

    branchStarts[branchStarts.length - 1] = false;
    index += 1;
  }

  const current = branchStarts.length - 1;
  return branchStarts[current];
}