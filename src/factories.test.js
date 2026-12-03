import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import nextPlugin from "@next/eslint-plugin-next";

import { createBoundariesConfig } from "./boundaries.js";
import { createExpoAppConfig } from "./expo-app.js";
import { createNextAppConfig } from "./next-app.js";
import { createReactAppConfig } from "./react-app.js";
import { MANDATORY_ERROR_RULES, ruleSeverity } from "./shared-rules.js";

const packageRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(packageRoot);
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

test("test files receive testing-library flat/react config", () => {
  const configs = createReactAppConfig({ tsconfigRootDir });
  const rules = collectTestFileRules(configs);
  assert.ok(
    Object.keys(rules).some((key) => key.startsWith("testing-library/")),
    "test block should include testing-library rules",
  );
});

test("fixture lint: legal file passes, bad samples fail expected rules", async () => {
  const { ESLint } = await import("eslint");
  const fixtureConfig = join(repoRoot, "fixtures", "eslint.config.js");
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: fixtureConfig,
  });

  const legal = await eslint.lintFiles([
    join(repoRoot, "fixtures", "legal.tsx"),
  ]);
  assert.equal(legal[0]?.errorCount, 0, "legal fixture should have no errors");

  const badEffect = await eslint.lintFiles([
    join(repoRoot, "fixtures", "bad-set-state-in-effect.tsx"),
  ]);
  const effectMessages = badEffect[0]?.messages ?? [];
  assert.ok(
    effectMessages.some((m) => m.ruleId === "react-hooks/set-state-in-effect"),
    "bad-set-state-in-effect should violate set-state-in-effect",
  );

  const badSwitch = await eslint.lintFiles([
    join(repoRoot, "fixtures", "bad-switch-exhaustiveness.ts"),
  ]);
  const switchMessages = badSwitch[0]?.messages ?? [];
  assert.ok(
    switchMessages.some(
      (m) => m.ruleId === "@typescript-eslint/switch-exhaustiveness-check",
    ),
    "bad-switch should violate switch-exhaustiveness-check",
  );
});

