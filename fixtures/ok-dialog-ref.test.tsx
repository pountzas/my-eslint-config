// fallow-ignore-file unused-file
import { useRef } from "react";

export function OkDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  return <dialog ref={dialogRef} />;
}