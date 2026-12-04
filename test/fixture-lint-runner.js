import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(testDir);

/**
 * @typedef {(
 *   | {
 *       file: string;
 *       config: string;
 *       errorCount: 0;
 *     }
 *   | {
 *       file: string;
 *       config: string;
 *       expectedRuleId: string;
 *     }
 *   | {
 *       file: string;
 *       config: string;
 *       expectedRuleIds: string[];
 *     }
 *   | {
 *       file: string;
 *       config: string;
 *       expectedRuleIdPrefix: string;
 *     }
 *   | {
 *       file: string;
 *       config: string;
 *       absentRuleIds: string[];
 *     }
 * )} FixtureLintCase
 */

/** @type {FixtureLintCase[]} */
export const FIXTURE_LINT_CASES = [
  { file: "legal.tsx", config: "eslint.config.js", errorCount: 0 },
  { file: "next-legal.tsx", config: "eslint.config.next.js", errorCount: 0 },
  { file: "legal.tsx", config: "eslint.config.expo.js", errorCount: 0 },
  {
    file: "bad-set-state-in-effect.tsx",
    config: "eslint.config.js",
    expectedRuleId: "react-hooks/set-state-in-effect",
  },
  {
    file: "bad-switch-exhaustiveness.ts",
    config: "eslint.config.js",
    expectedRuleId: "@typescript-eslint/switch-exhaustiveness-check",
  },
  {
    file: "bad-next-link.tsx",
    config: "eslint.config.next.js",
    expectedRuleIdPrefix: "@next/next/",
  },
  {
    file: "bad-react-fc.tsx",
    config: "eslint.config.js",
    expectedRuleIds: [
      "@typescript-eslint/no-restricted-types",
      "no-restricted-syntax",
    ],
  },
  {
    file: "bad-react-function-component.tsx",
    config: "eslint.config.js",
    expectedRuleIds: [
      "no-restricted-syntax",
      "@typescript-eslint/no-restricted-types",
    ],
  },
  {
    file: "ok-other-function-component.tsx",
    config: "eslint.config.js",
    absentRuleIds: ["no-restricted-syntax"],
  },
  {
    file: "relaxed-explicit-any.test.tsx",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "bad-testing-library.test.tsx",
    config: "eslint.config.js",
    expectedRuleIdPrefix: "testing-library/",
  },
];

/** @param {string} configFileName */
function eslintForFixtureConfig(configFileName) {
  return new ESLint({
    cwd: repoRoot,
    overrideConfigFile: join(repoRoot, "fixtures", configFileName),
  });
}

/** @param {FixtureLintCase} caseRow */
export async function assertFixtureCase(caseRow) {
  assert.fail(`fixture runner not implemented for ${caseRow.file}`);
}