// fallow-ignore-file unused-file
export function narrowWithAs(value: unknown): number {
  return value as number;
}

export function narrowWithAngle(value: unknown): number {
  return <number>value;
}