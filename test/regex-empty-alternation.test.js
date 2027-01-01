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
});