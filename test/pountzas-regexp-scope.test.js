import assert from "node:assert/strict";
import test from "node:test";

import { ESLint } from "eslint";

import { pountzasPlugin } from "../src/pountzas-plugin.js";

/**
 * @param {string} code
 */
async function lintWithRule(code) {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      {
        languageOptions: { ecmaVersion: "latest", sourceType: "module" },
        plugins: { pountzas: pountzasPlugin },
        rules: { "pountzas/no-empty-regex-alternation": "error" },
      },
    ],
  });
  const [result] = await eslint.lintText(code, { filePath: "fixture.js" });
  return result.messages.filter(
    (message) => message.ruleId === "pountzas/no-empty-regex-alternation",
  );
}

test("no-empty-regex-alternation skips local parameter named RegExp", async () => {
  const hits = await lintWithRule(
    "export function makePattern(RegExp) { return RegExp('a|'); }\n",
  );
  assert.equal(hits.length, 0);
});

test("no-empty-regex-alternation flags global RegExp with empty alternation", async () => {
  const hits = await lintWithRule("export const r = RegExp('a|');\n");
  assert.equal(hits.length, 1);
});