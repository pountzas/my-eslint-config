import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { ESLint } from "eslint";
import tseslint from "typescript-eslint";

import { createBoundariesConfig } from "../src/boundaries.js";

const elements = [
  { type: "lib", pattern: "src/lib/**" },
  { type: "app", pattern: "src/app/**" },
  { type: "shared", pattern: "src/shared/**" },
];

const policies = [
  { from: "lib", allow: ["lib", "shared"] },
  { from: "lib", disallow: "app" },
];

const entryPoints = [
  { target: ["lib", "app", "shared"], allow: "**" },
];

const TS_FILES = {
  "tsconfig.json": JSON.stringify(
    {
      compilerOptions: {
        module: "ESNext",
        moduleResolution: "Bundler",
        paths: { "@/*": ["src/*"] },
        baseUrl: ".",
      },
      include: ["src/**/*.ts"],
    },
    null,
    2,
  ),
  "src/app/page.ts": "export const page = 1;\n",
  "src/shared/util.ts": "export const util = 1;\n",
  "src/lib/bad-alias.ts":
    'import { page } from "@/app/page";\nexport const x = page;\n',
  "src/lib/bad-relative.ts":
    'import { page } from "../app/page";\nexport const x = page;\n',
  "src/lib/good.ts":
    'import { util } from "../shared/util";\nexport const y = util;\n',
};

function writeTsProject() {
  const dir = mkdtempSync(join(tmpdir(), "boundaries-ts-"));
  for (const [rel, text] of Object.entries(TS_FILES)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

/**
 * @param {string} dir
 * @param {import('eslint').Linter.Config[]} blocks
 */
async function lintTs(dir, blocks) {
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ["**/*.ts"],
        languageOptions: {
          sourceType: "module",
          parser: tseslint.parser,
          parserOptions: { ecmaVersion: "latest" },
        },
      },
      ...blocks,
    ],
  });
  const results = await eslint.lintFiles(["src"]);
  return results
    .flatMap((r) =>
      r.messages.map((m) => ({
        file: r.filePath.slice(dir.length + 1).replaceAll("\\", "/"),
        line: m.line,
        ruleId: m.ruleId,
        message: m.message,
        fatal: m.fatal === true,
      })),
    )
    .sort((p, q) =>
      `${p.file}:${p.line}:${p.ruleId}`.localeCompare(
        `${q.file}:${q.line}:${q.ruleId}`,
      ),
    );
}

function ruleIdsForFile(messages, rel) {
  return messages
    .filter((m) => m.file === rel && m.ruleId)
    .map((m) => m.ruleId);
}

test("createBoundariesConfig sets typescript import resolver from tsconfigRootDir", () => {
  const root = "/app";
  const block = createBoundariesConfig({
    files: ["src/**/*.ts"],
    elements,
    policies,
    entryPoints,
    tsconfigRootDir: root,
  });
  assert.deepEqual(block.settings?.["import/resolver"], {
    typescript: {
      alwaysTryTypes: true,
      project: join(root, "tsconfig.json"),
    },
  });
});

test("createBoundariesConfig defaults typescript import resolver without tsconfigRootDir", () => {
  const block = createBoundariesConfig({
    files: ["src/**/*.ts"],
    elements,
    policies,
    entryPoints,
  });
  assert.deepEqual(block.settings?.["import/resolver"], { typescript: true });
});

test("createBoundariesConfig defaults typescript import resolver when tsconfigRootDir is empty", () => {
  const block = createBoundariesConfig({
    files: ["src/**/*.ts"],
    elements,
    policies,
    entryPoints,
    tsconfigRootDir: "",
  });
  assert.deepEqual(block.settings?.["import/resolver"], { typescript: true });
});

test("createBoundariesConfig normalizes trailing slash on tsconfigRootDir for project path", () => {
  const root = "/app/";
  const block = createBoundariesConfig({
    files: ["src/**/*.ts"],
    elements,
    policies,
    entryPoints,
    tsconfigRootDir: root,
  });
  const resolver = block.settings?.["import/resolver"];
  assert.equal(
    resolver?.typescript?.project,
    join(root, "tsconfig.json"),
    "project path must not contain a double path separator",
  );
});

test("createBoundariesConfig resolves TypeScript alias and extensionless imports", async () => {
  const dir = writeTsProject();
  try {
    const block = createBoundariesConfig({
      files: ["src/**/*.ts"],
      elements,
      policies,
      entryPoints,
      tsconfigRootDir: dir,
    });
    const messages = await lintTs(dir, [block]);
    const text = messages.map((m) => m.message).join("\n");
    assert.ok(!text.includes("Resolve error"), text);

    const aliasRules = ruleIdsForFile(messages, "src/lib/bad-alias.ts");
    assert.ok(
      aliasRules.includes("boundaries/element-types"),
      `expected boundaries/element-types on alias import, got ${aliasRules.join(", ")}`,
    );

    const relativeRules = ruleIdsForFile(messages, "src/lib/bad-relative.ts");
    assert.ok(
      relativeRules.includes("boundaries/element-types"),
      `expected boundaries/element-types on extensionless relative import, got ${relativeRules.join(", ")}`,
    );

    const goodRules = ruleIdsForFile(messages, "src/lib/good.ts").filter((id) =>
      id.startsWith("boundaries/"),
    );
    assert.deepEqual(goodRules, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});