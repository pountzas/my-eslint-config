import assert from "node:assert/strict";

declare function expect(value: unknown): void;

export function vacuousNodeAssert(): void {
  assert.ok(true);
}

export function vacuousExpect(): void {
  expect(true);
}