import assert from "node:assert/strict";

export function computedAssertOk(received: number): void {
  const method = "ok";
  assert[method](received > 0, received);
}