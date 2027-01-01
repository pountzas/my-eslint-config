// fallow-ignore-file unused-file
export function voidInsideCatch(): void {
  Promise.reject(new Error("fail")).catch(() => {
    void Promise.resolve();
  });
}

export function voidInsideThen(): void {
  Promise.resolve().then(() => {
    void Promise.resolve();
  });
}

export function voidInsideFinally(): void {
  Promise.resolve().finally(function () {
    void Promise.resolve();
  });
}