// fallow-ignore-file unused-file
type Status = "a" | "b";

export function badSwitch(status: Status): number {
  switch (status) {
    case "a":
      return 1;
  }
}
