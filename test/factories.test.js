import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import nextPlugin from "@next/eslint-plugin-next";

import { createBoundariesConfig } from "../src/boundaries.js";
import { createExpoAppConfig } from "../src/expo-app.js";
import { createNextAppConfig } from "../src/next-app.js";
import { createReactAppConfig } from "../src/react-app.js";
import {
  MANDATORY_ERROR_RULES,
  MJS_TEST_FILE_PATTERNS,
  ruleSeverity,
} from "../src/shared-rules.js";

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(testDir);
const tsconfigRootDir = repoRoot;

const MANDATORY_RULE_NAMES = Object.keys(MANDATORY_ERROR_RULES);

/** @param {string | string[] | undefined} files */
function flattenFilePatterns(files) {
  if (!files) {
    return [];
  }
  /** @param {unknown} value */
  function walk(value) {
    if (typeof value === "string") {
      return [value];
    }
    if (Array.isArray(value)) {
      return value.flatMap(walk);
    }
    return [];
  }
  return walk(files);
}

/** @param {string} pattern */
function isTestPattern(pattern) {
  return (
    pattern.includes("test") ||
    pattern.includes("spec") ||
    pattern.includes("__tests__")
  );
}

/**
 * @param {import('eslint').Linter.Config[]} configs
 * @returns {Record<string, import('eslint').Linter.RuleEntry>}
 */
function collectProductionTypedRules(configs) {
  /** @type {Record<string, import('eslint').Linter.RuleEntry>} */
  const merged = {};
  for (const entry of configs) {
    if (!entry.rules) {
      continue;
    }
    const patterns = flattenFilePatterns(entry.files);
    if (patterns.length === 0) {
      continue;
    }
    if (patterns.some(isTestPattern)) {
      continue;
    }
    const targetsTyped = patterns.some(
      (pattern) => pattern.includes("{ts") || pattern.includes(".tsx") || pattern.endsWith(".ts"),
    );
    if (!targetsTyped) {
      continue;
    }
    Object.assign(merged, entry.rules);
  }
  return merged;
}

/**
 * @param {import('eslint').Linter.Config[]} configs
 * @returns {Record<string, import('eslint').Linter.RuleEntry>}
 */
function collectTestFileRules(configs) {
  /** @type {Record<string, import('eslint').Linter.RuleEntry>} */
  const merged = {};
  for (const entry of configs) {
    if (!entry.rules) {
      continue;
    }
    const patterns = flattenFilePatterns(entry.files);
    if (!patterns.some(isTestPattern)) {
      continue;
    }
    Object.assign(merged, entry.rules);
  }
  return merged;
}

/** @param {import('eslint').Linter.Config[]} configs */
function assertMandatoryErrors(configs) {
  const rules = collectProductionTypedRules(configs);
  for (const name of MANDATORY_RULE_NAMES) {
    assert.equal(
      ruleSeverity(rules, name),
      "error",
      `expected ${name} to be error`,
    );
  }
}

/** @param {import('eslint').Linter.Config[]} configs */
function extendsCoreWebVitals(configs) {
  for (const entry of configs) {
    const extended = entry.extends;
    if (!extended) {
      continue;
    }
    const list = Array.isArray(extended) ? extended : [extended];
    if (list.some((item) => item === nextPlugin.configs["core-web-vitals"])) {
      return true;
    }
  }
  return Object.keys(collectProductionTypedRules(configs)).some((key) =>
    key.startsWith("@next/next/"),
  );
}

test("react-hooks dependency is v7 or later", () => {
  const pkg = JSON.parse(
    readFileSync(join(repoRoot, "package.json"), "utf8"),
  );
  const range = pkg.dependencies["eslint-plugin-react-hooks"];
  assert.match(range, /^[\^~]?7\./);
});

test("createReactAppConfig applies mandatory error rules", () => {
  const configs = createReactAppConfig({ tsconfigRootDir });
  assert.ok(Array.isArray(configs));
  assertMandatoryErrors(configs);
});

test("createNextAppConfig applies mandatory rules and enables @next/next", () => {
  const configs = createNextAppConfig({
    tsconfigRootDir,
    nextRootDir: tsconfigRootDir,
  });
  assertMandatoryErrors(configs);
  assert.ok(
    extendsCoreWebVitals(configs),
    "expected @next/next rules from core-web-vitals",
  );
});

test("createExpoAppConfig constructs and applies mandatory rules", () => {
  const configs = createExpoAppConfig({ tsconfigRootDir });
  assert.ok(Array.isArray(configs));
  assertMandatoryErrors(configs);
});

test("createBoundariesConfig wires boundaries plugin", () => {
  const block = createBoundariesConfig({
    files: ["src/**/*.{ts,tsx}"],
    elements: [{ type: "feature", pattern: "src/features/*" }],
    policies: [{ from: "feature", allow: ["feature"] }],
    entryPoints: [{ target: "feature", allow: "index.ts" }],
  });
  assert.ok(block.plugins?.boundaries);
  assert.ok(block.rules?.["boundaries/element-types"]);
  assert.ok(block.rules?.["boundaries/entry-point"]);
});

/**
 * @param {string | string[]} files
 */
async function lintBoundaries(files) {
  const block = createBoundariesConfig({
    files,
    elements: [{ type: "pkg", pattern: "package.json" }],
    policies: [{ from: "pkg", allow: ["pkg"] }],
    entryPoints: [{ target: "pkg", allow: "package.json" }],
  });
  assert.equal(Array.isArray(block), false);
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: true,
    overrideConfig: [block],
  });
  let thrown = "";
  try {
    await eslint.lintFiles([join(repoRoot, "package.json")]);
  } catch (error) {
    thrown = error instanceof Error ? error.message : String(error);
  }
  assert.equal(thrown, "");
}

test("ESLint loads a boundaries block", async () => {
  await lintBoundaries(["package.json"]);
});

test("ESLint loads a boundaries block when files is a string", async () => {
  await lintBoundaries("package.json");
});

test("README says createBoundariesConfig returns one object", () => {
  const readme = readFileSync(join(repoRoot, "README.md"), "utf8");
  assert.match(
    readme,
    /createBoundariesConfig\(\) returns one object and must not be spread/,
  );
});

/** @param {string} readme */
function readmeLintStagedJsonFence(readme) {
  const heading = "## Pre-commit / lint-staged";
  const start = readme.indexOf(heading);
  assert.notEqual(start, -1, "README must include a lint-staged section");
  const after = readme.slice(start + heading.length);
  const nextHeading = after.search(/\n## /);
  const section = nextHeading === -1 ? after : after.slice(0, nextHeading);
  const match = section.match(/```json\s*\r?\n([\s\S]*?)\r?\n```/);
  assert.ok(match, "lint-staged section must include a json code block");
  return match[1];
}

test("README documents lint-staged with --max-warnings 0 and --no-warn-ignored", () => {
  const readme = readFileSync(join(repoRoot, "README.md"), "utf8");
  assert.match(readme, /lint-staged/i);
  const fence = readmeLintStagedJsonFence(readme);
  assert.match(
    fence,
    /eslint --max-warnings 0 --no-warn-ignored/,
    "lint-staged snippet must run eslint --max-warnings 0 --no-warn-ignored",
  );
});

test("test files receive testing-library flat/react config", () => {
  const configs = createReactAppConfig({ tsconfigRootDir });
  const rules = collectTestFileRules(configs);
  assert.ok(
    Object.keys(rules).some((key) => key.startsWith("testing-library/")),
    "test block should include testing-library rules",
  );
});

/** @param {import('eslint').Linter.Config[]} configs */
function assertMjsVacuousAndRegexBlock(configs) {
  const mjsBlock = configs.find((entry) => {
    const patterns = flattenFilePatterns(entry.files);
    return patterns.some((pattern) => pattern === MJS_TEST_FILE_PATTERNS[0]);
  });
  assert.ok(mjsBlock, "expected a config block for *.test.mjs");
  assert.equal(
    ruleSeverity(mjsBlock.rules, "pountzas/no-empty-regex-alternation"),
    "error",
  );
  const syntax = mjsBlock.rules?.["no-restricted-syntax"];
  assert.ok(Array.isArray(syntax));
  const selectors = syntax.slice(1);
  assert.ok(
    selectors.some(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        "selector" in item &&
        String(item.selector).includes("assert"),
    ),
    "mjs block should ban vacuous assert.ok(true)",
  );
}

test("app factories apply vacuous and regex rules to .test.mjs", () => {
  assertMjsVacuousAndRegexBlock(createReactAppConfig({ tsconfigRootDir }));
  assertMjsVacuousAndRegexBlock(
    createNextAppConfig({ tsconfigRootDir, nextRootDir: tsconfigRootDir }),
  );
  assertMjsVacuousAndRegexBlock(createExpoAppConfig({ tsconfigRootDir }));
});

/** @param {import('eslint').Linter.Config[]} configs */
function assertEslintDisableHygiene(configs) {
  const hygiene = configs.find(
    (entry) =>
      entry.linterOptions?.reportUnusedDisableDirectives === "error" &&
      entry.plugins?.["@eslint-community/eslint-comments"] &&
      entry.rules?.["@eslint-community/eslint-comments/no-unlimited-disable"] ===
        "error",
  );
  assert.ok(
    hygiene,
    "expected a config entry with unused-disable errors and no-unlimited-disable",
  );
}

test("app factories enforce eslint-disable hygiene", () => {
  assertEslintDisableHygiene(createReactAppConfig({ tsconfigRootDir }));
  assertEslintDisableHygiene(
    createNextAppConfig({ tsconfigRootDir, nextRootDir: tsconfigRootDir }),
  );
  assertEslintDisableHygiene(createExpoAppConfig({ tsconfigRootDir }));
});

/** @param {import('eslint').Linter.Config[]} configs */
function assertImportExtraneousError(configs) {
  const rules = collectProductionTypedRules(configs);
  assert.equal(
    ruleSeverity(rules, "import/no-extraneous-dependencies"),
    "error",
    "expected import/no-extraneous-dependencies to be error",
  );
}

test("app factories enable import/no-extraneous-dependencies as error", () => {
  assertImportExtraneousError(createReactAppConfig({ tsconfigRootDir }));
  assertImportExtraneousError(
    createNextAppConfig({ tsconfigRootDir, nextRootDir: tsconfigRootDir }),
  );
  assertImportExtraneousError(createExpoAppConfig({ tsconfigRootDir }));
});

test("createExpoAppConfig ends with an explicit settings.react.version (never \"detect\")", () => {
  const configs = createExpoAppConfig({ tsconfigRootDir });
  const last = configs.at(-1);
  const reactVersion = JSON.parse(
    readFileSync(join(repoRoot, "node_modules", "react", "package.json"), "utf8"),
  ).version;
  assert.notEqual(last.settings?.react?.version, "detect");
  assert.equal(last.settings?.react?.version, reactVersion);
});

test("createExpoAppConfig falls back to React 19.0 when React cannot be resolved", () => {
  const dir = mkdtempSync(join(tmpdir(), "eslint-config-no-react-"));
  try {
    writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
    const configs = createExpoAppConfig({ tsconfigRootDir: dir });
    assert.equal(configs.at(-1).settings?.react?.version, "19.0");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
