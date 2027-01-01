// fallow-ignore-file unused-file
export function returnsNestedPromise(): Promise<void> {
  return Promise.reject(new Error("fail")).catch(() => {
    return Promise.resolve();
  });
}