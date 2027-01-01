// fallow-ignore-file unused-file
export function topLevelVoidOnChain(): void {
  void Promise.resolve().then(() => {});
}