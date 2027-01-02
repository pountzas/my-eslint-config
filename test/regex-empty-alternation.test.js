import assert from "node:assert/strict";
import test from "node:test";

import { hasEmptyRegexAlternation } from "../src/regex-empty-alternation.js";

test("hasEmptyRegexAlternation flags empty alternation branches", () => {
  assert.equal(hasEmptyRegexAlternation("a||b"), true);
  assert.equal(hasEmptyRegexAlternation("|a"), true);
  assert.equal(hasEmptyRegexAlternation("a|"), true);
});

test("hasEmptyRegexAlternation allows valid alternation and escaped pipes", () => {
  assert.equal(hasEmptyRegexAlternation("a|b"), false);
  assert.equal(hasEmptyRegexAlternation("a\\|\\|b"), false);
  assert.equal(hasEmptyRegexAlternation("a\\|"), false);
  assert.equal(hasEmptyRegexAlternation("x\\||y"), false);
  assert.equal(hasEmptyRegexAlternation("[|]"), false);
  assert.equal(hasEmptyRegexAlternation("a[|]b"), false);
  assert.equal(hasEmptyRegexAlternation(""), false);
});

test("hasEmptyRegexAlternation flags empty branches inside groups and lookaheads", () => {
  assert.equal(hasEmptyRegexAlternation("(a|)"), true);
  assert.equal(hasEmptyRegexAlternation("(|a)"), true);
  assert.equal(hasEmptyRegexAlternation("(?:|a)"), true);
  assert.equal(hasEmptyRegexAlternation("a(?=|)"), true);
});

test("hasEmptyRegexAlternation still flags lone pipe pattern", () => {
  assert.equal(hasEmptyRegexAlternation("|"), true);
});

test("hasEmptyRegexAlternation does not flag empty groups without alternation", () => {
  assert.equal(hasEmptyRegexAlternation("()"), false);
  assert.equal(hasEmptyRegexAlternation("(?:)"), false);
  assert.equal(hasEmptyRegexAlternation("(?<name>)"), false);
});

test("hasEmptyRegexAlternation regression guard for valid groups and escapes", () => {
  assert.equal(hasEmptyRegexAlternation("\\(|a"), false);
  assert.equal(hasEmptyRegexAlternation("(?<name>a|b)"), false);
});

test("hasEmptyRegexAlternation flags empty branches after lookbehind groups", () => {
  assert.equal(hasEmptyRegexAlternation("(?<=a)|"), true);
  assert.equal(hasEmptyRegexAlternation("(?<!a)|"), true);
  assert.equal(hasEmptyRegexAlternation("(?<name>a)|"), true);
});