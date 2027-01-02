import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { ESLint } from "eslint";

import { createExpoAppConfig } from "../src/expo-app.js";
import { createNextAppConfig } from "../src/next-app.js";
import { createReactAppConfig } from "../src/react-app.js";

const npmCli =
  process.env.npm_execpath ??
  join(
    dirname(process.execPath),
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js",
  );

const FACTORIES = [
  {
    name: "react",
    config: (root) => createReactAppConfig({ tsconfigRootDir: root }),
  },
  {
    name: "next",
    config: (root) =>
      createNextAppConfig({ tsconfigRootDir: root, nextRootDir: root }),
  },
  {
    name: "expo",
    config: (root) => createExpoAppConfig({ tsconfigRootDir: root }),
  },
];

/**
 * @param {string} root
 * @param {import('eslint').Linter.Config[]} preset
 * @param {string[]} lintTargets
 */
async function lintProject(root, preset, lintTargets) {
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: preset,
    cache: false,
  });
  return eslint.lintFiles(lintTargets);
}

/**
 * @param {import('eslint').ESLint.LintResult[]} results
 * @param {string} ruleId
 */
function messagesForRule(results, ruleId) {
  return results.flatMap((file) =>
    (file.messages ?? []).filter((message) => message.ruleId === ruleId),
  );
}

/** @param {string} root */
function installPackage(root, spec) {
  const result = spawnSync(
    process.execPath,
    [npmCli, "install", "--no-audit", "--no-fund", "--silent", spec],
    { cwd: root, encoding: "utf8", timeout: 120_000 },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

function writeMinimalProject(root) {
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify(
      {
        name: "extraneous-fixture",
        type: "module",
        devDependencies: { vitest: "3.0.0" },
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(root, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        jsx: "preserve",
        module: "ESNext",
        moduleResolution: "bundler",
        noEmit: true,
      },
      include: ["**/*.ts", "**/*.tsx"],
    }),
  );
  mkdirSync(join(root, "src"), { recursive: true });
}

for (const factory of FACTORIES) {
  test(`${factory.name} reports extraneous production import`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-bad-"));
    try {
      writeMinimalProject(root);
      installPackage(root, "left-pad@0.0.3");
      writeFileSync(join(root, "package.json"), JSON.stringify(
        {
          name: "extraneous-fixture",
          type: "module",
          devDependencies: { vitest: "3.0.0" },
        },
        null,
        2,
      ));
      writeFileSync(
        join(root, "src", "bad.ts"),
        'import leftPad from "left-pad";\nexport const x: string = leftPad("a", 2);\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/bad.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.ok(hits.length > 0, "expected import/no-extraneous-dependencies");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${factory.name} allows devDependency import in test files`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-test-ok-"));
    try {
      writeMinimalProject(root);
      installPackage(root, "vitest@3.0.0");
      writeFileSync(
        join(root, "src", "ok.test.ts"),
        'import { describe, it, expect } from "vitest";\ndescribe("x", () => { it("y", () => { expect(1).toBe(1); }); });\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/ok.test.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${factory.name} ignores relative and node: imports`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-relative-"));
    try {
      writeMinimalProject(root);
      writeFileSync(join(root, "src", "util.ts"), "export const util = 1;\n");
      writeFileSync(
        join(root, "src", "ok.ts"),
        'import { util } from "./util.js";\nimport path from "node:path";\nexport const merged = util + path.sep.length;\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/ok.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}