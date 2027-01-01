export function stubUnknownAsObject(value: unknown): { id: number } {
  return value as { id: number };
}