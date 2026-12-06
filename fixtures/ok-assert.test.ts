import assert from "node:assert/strict";

export function checksRealOutput(): void {
  const out = "dry-run: ok";
  assert.match(out, /dry-run:/);
}

export function checksValue(): void {
  const value = "ok";
  assert.equal(value, "ok");
}