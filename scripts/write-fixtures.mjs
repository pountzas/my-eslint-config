import { writeFileSync } from "node:fs";

writeFileSync(
  "fixtures/bad-next-link.tsx",
  `export function BadNext(): JSX.Element {
  return <a href="/about">About</a>;
}
`,
);
writeFileSync("fixtures/bad-react-fc.tsx", "export const Bad: React.FC = () => null;\n");
writeFileSync(
  "fixtures/relaxed-explicit-any.test.tsx",
  "export function usesAny(value: any): any {\n  return value;\n}\n",
);
writeFileSync(
  "fixtures/bad-testing-library.test.tsx",
  `import { render, screen } from "@testing-library/react";

export function badQuery(): void {
  render(<div data-testid="x">hi</div>);
  screen.getByTestId("x").innerHTML;
}
`,
);
writeFileSync(
  "fixtures/next-legal.tsx",
  "export function legalNext(): null {\n  return null;\n}\n",
);
