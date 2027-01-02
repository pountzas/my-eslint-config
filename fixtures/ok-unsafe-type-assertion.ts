// fallow-ignore-file unused-file
type Payload = { id: number };

export function widenToUnknown(value: Payload): unknown {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- fixture: widening `as unknown` is allowed
  return value as unknown;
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