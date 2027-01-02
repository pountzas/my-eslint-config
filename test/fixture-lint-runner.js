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
 *       expectedMessageIncludes?: string;
 *       expectedCount?: number;
 *     }
 *   | {
 *       file: string;
 *       config: string;
 *       expectedRuleCounts: Record<string, number>;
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
 *   | {
 *       file: string;
 *       config: string;
 *       expectedUnusedDisableDirectives: number;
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
  {
    file: "bad-vacuous-assert-ok.test.ts",
    config: "eslint.config.js",
    expectedRuleId: "no-restricted-syntax",
    expectedMessageIncludes: "Assert the value or output",
  },
  {
    file: "bad-vacuous-assert-expect.test.ts",
    config: "eslint.config.js",
    expectedRuleId: "no-restricted-syntax",
    expectedMessageIncludes: "Assert the value or output",
  },
  {
    file: "ok-assert.test.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "ok-assert-computed-member.test.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "bad-vacuous-mjs.test.mjs",
    config: "eslint.config.js",
    expectedRuleCounts: {
      "no-restricted-syntax": 2,
      "pountzas/no-empty-regex-alternation": 1,
    },
  },
  {
    file: "bad-empty-regex-alt.test.ts",
    config: "eslint.config.js",
    expectedRuleId: "pountzas/no-empty-regex-alternation",
    expectedMessageIncludes: "empty alternation",
    expectedCount: 3,
  },
  {
    file: "bad-regexp-call.test.ts",
    config: "eslint.config.js",
    expectedRuleId: "pountzas/no-empty-regex-alternation",
    expectedMessageIncludes: "empty alternation",
  },
  {
    file: "ok-regex-alt.test.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "ok-mjs-top-level-await.test.mjs",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "bad-void-promise-callbacks.ts",
    config: "eslint.config.js",
    expectedRuleId: "no-restricted-syntax",
    expectedMessageIncludes: "Return the promise",
    expectedCount: 3,
  },
  {
    file: "ok-void-in-receiver-callback.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "ok-return-promise-from-catch.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "ok-top-level-void-promise.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "bad-dialog-open.tsx",
    config: "eslint.config.js",
    expectedRuleId: "no-restricted-syntax",
    expectedMessageIncludes: "showModal()",
    expectedCount: 2,
  },
  {
    file: "ok-dialog-ref.test.tsx",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "bad-unsafe-type-assertion.ts",
    config: "eslint.config.js",
    expectedRuleCounts: {
      "@typescript-eslint/no-unsafe-type-assertion": 2,
    },
  },
  {
    file: "bad-unsafe-type-assertion.ts",
    config: "eslint.config.next.js",
    expectedRuleCounts: {
      "@typescript-eslint/no-unsafe-type-assertion": 2,
    },
  },
  {
    file: "bad-unsafe-type-assertion.ts",
    config: "eslint.config.expo.js",
    expectedRuleCounts: {
      "@typescript-eslint/no-unsafe-type-assertion": 2,
    },
  },
  {
    file: "ok-unsafe-type-assertion.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "relaxed-unsafe-type-assertion.test.ts",
    config: "eslint.config.js",
    absentRuleIds: ["@typescript-eslint/no-unsafe-type-assertion"],
  },
  {
    file: "bad-unused-eslint-disable-next-line.ts",
    config: "eslint.config.js",
    expectedUnusedDisableDirectives: 1,
  },
  {
    file: "bad-unused-eslint-disable-next-line.ts",
    config: "eslint.config.next.js",
    expectedUnusedDisableDirectives: 1,
  },
  {
    file: "bad-unused-eslint-disable-next-line.ts",
    config: "eslint.config.expo.js",
    expectedUnusedDisableDirectives: 1,
  },
  {
    file: "bad-blanket-eslint-disable.ts",
    config: "eslint.config.js",
    expectedRuleId: "@eslint-community/eslint-comments/no-unlimited-disable",
  },
  {
    file: "bad-blanket-eslint-disable.ts",
    config: "eslint.config.next.js",
    expectedRuleId: "@eslint-community/eslint-comments/no-unlimited-disable",
  },
  {
    file: "bad-blanket-eslint-disable.ts",
    config: "eslint.config.expo.js",
    expectedRuleId: "@eslint-community/eslint-comments/no-unlimited-disable",
  },
  {
    file: "bad-blanket-eslint-disable-next-line.ts",
    config: "eslint.config.js",
    expectedRuleId: "@eslint-community/eslint-comments/no-unlimited-disable",
  },
  {
    file: "bad-blanket-eslint-disable-next-line.ts",
    config: "eslint.config.next.js",
    expectedRuleId: "@eslint-community/eslint-comments/no-unlimited-disable",
  },
  {
    file: "bad-blanket-eslint-disable-next-line.ts",
    config: "eslint.config.expo.js",
    expectedRuleId: "@eslint-community/eslint-comments/no-unlimited-disable",
  },
  {
    file: "ok-named-eslint-disable.ts",
    config: "eslint.config.js",
    errorCount: 0,
  },
  {
    file: "ok-named-eslint-disable.ts",
    config: "eslint.config.next.js",
    errorCount: 0,
  },
  {
    file: "ok-named-eslint-disable.ts",
    config: "eslint.config.expo.js",
    errorCount: 0,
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
  const eslint = eslintForFixtureConfig(caseRow.config);
  const results = await eslint.lintFiles([
    join(repoRoot, "fixtures", caseRow.file),
  ]);
  const result = results[0];
  assert.ok(result, `no lint result for fixtures/${caseRow.file}`);
  const messages = result.messages ?? [];

  if ("errorCount" in caseRow && caseRow.errorCount === 0) {
    assert.equal(
      result.errorCount,
      0,
      `fixtures/${caseRow.file} should have no errors`,
    );
    return;
  }

  if ("absentRuleIds" in caseRow) {
    for (const ruleId of caseRow.absentRuleIds) {
      const hits = messages.filter((message) => message.ruleId === ruleId);
      assert.equal(
        hits.length,
        0,
        `fixtures/${caseRow.file} should not report ${ruleId}`,
      );
    }
    return;
  }

  if ("expectedUnusedDisableDirectives" in caseRow) {
    const unused = messages.filter(
      (message) =>
        message.ruleId === null &&
        /Unused eslint-disable directive/i.test(message.message ?? ""),
    );
    assert.equal(
      unused.length,
      caseRow.expectedUnusedDisableDirectives,
      `fixtures/${caseRow.file} should report ${caseRow.expectedUnusedDisableDirectives} unused eslint-disable directive(s), got ${unused.length}`,
    );
    return;
  }

  if ("expectedRuleId" in caseRow) {
    const matching = messages.filter(
      (message) => message.ruleId === caseRow.expectedRuleId,
    );
    assert.ok(
      matching.length > 0,
      `fixtures/${caseRow.file} should report ${caseRow.expectedRuleId}`,
    );
    if ("expectedCount" in caseRow && caseRow.expectedCount !== undefined) {
      assert.equal(
        matching.length,
        caseRow.expectedCount,
        `fixtures/${caseRow.file} should report ${caseRow.expectedRuleId} exactly ${caseRow.expectedCount} time(s)`,
      );
    }
    if ("expectedMessageIncludes" in caseRow && caseRow.expectedMessageIncludes) {
      assert.ok(
        matching.some((message) =>
          (message.message ?? "").includes(caseRow.expectedMessageIncludes),
        ),
        `fixtures/${caseRow.file} should include message text "${caseRow.expectedMessageIncludes}" on ${caseRow.expectedRuleId}`,
      );
    }
    return;
  }

  if ("expectedRuleCounts" in caseRow) {
    for (const [ruleId, count] of Object.entries(caseRow.expectedRuleCounts)) {
      const hits = messages.filter((message) => message.ruleId === ruleId);
      assert.equal(
        hits.length,
        count,
        `fixtures/${caseRow.file} should report ${ruleId} exactly ${count} time(s), got ${hits.length}`,
      );
    }
    return;
  }

  if ("expectedRuleIds" in caseRow) {
    assert.ok(
      messages.some((message) =>
        caseRow.expectedRuleIds.includes(message.ruleId ?? ""),
      ),
      `fixtures/${caseRow.file} should report one of ${caseRow.expectedRuleIds.join(", ")}`,
    );
    return;
  }

  if ("expectedRuleIdPrefix" in caseRow) {
    assert.ok(
      messages.some((message) =>
        message.ruleId?.startsWith(caseRow.expectedRuleIdPrefix),
      ),
      `fixtures/${caseRow.file} should report a rule under ${caseRow.expectedRuleIdPrefix}`,
    );
    return;
  }

  const _exhaustive = caseRow;
  assert.fail(`unhandled fixture case: ${JSON.stringify(_exhaustive)}`);
}
