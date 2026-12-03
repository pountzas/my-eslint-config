import { render } from "@testing-library/react";

export function badQuery(): void {
  const { container } = render(<div>hi</div>);
  container.firstChild;
}
