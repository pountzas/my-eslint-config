// fallow-ignore-file unused-file
export function BadDialog({ isOpen }: { isOpen: boolean }) {
  return (
    <>
      <dialog open={isOpen} />
      <dialog open />
    </>
  );
}