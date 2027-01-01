// fallow-ignore-file unused-file
export function widenToUnknown(n: number): unknown {
  return n as unknown;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}

export function narrowWithGuard(value: unknown): number {
  if (isNumber(value)) {
    return value;
  }
  throw new Error("expected a number");
}