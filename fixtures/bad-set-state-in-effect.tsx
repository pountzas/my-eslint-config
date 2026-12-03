// fallow-ignore-file unused-file
import { useEffect, useState } from "react";

export function BadSetStateInEffect(): null {
  const [_n, setN] = useState(0);
  useEffect(() => {
    setN(1);
  }, []);
  return null;
}
