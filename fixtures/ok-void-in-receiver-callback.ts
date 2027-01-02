// fallow-ignore-file unused-file
function track(_item: number): Promise<void> {
  return Promise.resolve();
}

export function voidInMapNotInThenCallback(): void {
  const items = [1];
  void Promise.all(
    items.map((i) => {
      void track(i);
      return Promise.resolve();
    }),
  ).then(() => undefined);
}