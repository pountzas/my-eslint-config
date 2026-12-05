import test from "node:test";

import { assertFixtureCase, FIXTURE_LINT_CASES } from "./fixture-lint-runner.js";

for (const caseRow of FIXTURE_LINT_CASES) {
  test(`fixture lint: ${caseRow.file} (${caseRow.config})`, async () => {
    await assertFixtureCase(caseRow);
  });
}
