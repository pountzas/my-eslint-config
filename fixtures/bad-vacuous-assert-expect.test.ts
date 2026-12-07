declare function expect(value: unknown): void;

export function vacuousExpect(): void {
  expect(true);
}