/* global expect */
import assert from "node:assert/strict";

export function vacuousMjsAssert() {
  assert.ok(true);
  expect(true);
  return new RegExp("a||b");
}