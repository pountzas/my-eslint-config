import assert from "node:assert/strict";
import { ESLint } from "eslint";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import nextPlugin from "@next/eslint-plugin-next";

import { createBoundariesConfig } from "../src/boundaries.js";
import { createExpoAppConfig } from "../src/expo-app.js";
import { createNextAppConfig } from "../src/next-app.js";
import { createReactAppConfig } from "../src/react-app.js";
import { MANDATORY_ERROR_RULES, ruleSeverity } from "../src/shared-rules.js";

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



/** @param {string} configFileName */
function eslintForFixtureConfig(configFileName) {
  return new ESLint({
    cwd: repoRoot,
    overrideConfigFile: join(repoRoot, "fixtures", configFileName),
  });
}

test("expo fixture lint: config loads and lints legal file", async () => {
  const eslint = await eslintForFixtureConfig("eslint.config.expo.js");
  const result = await eslint.lintFiles([join(repoRoot, "fixtures", "legal.tsx")]);
  assert.equal(result[0]?.errorCount, 0, "expo legal fixture should pass");
});

test("next fixture lint: legal passes and bad link trips @next/next", async () => {
  const eslint = await eslintForFixtureConfig("eslint.config.next.js");
  const legal = await eslint.lintFiles([
    join(repoRoot, "fixtures", "next-legal.tsx"),
  ]);
  assert.equal(legal[0]?.errorCount, 0, "next legal fixture should pass");

  const bad = await eslint.lintFiles([
    join(repoRoot, "fixtures", "bad-next-link.tsx"),
  ]);
  const messages = bad[0]?.messages ?? [];
  assert.ok(
    messages.some((message) => message.ruleId?.startsWith("@next/next/")),
    "bad-next-link should violate an @next/next rule",
  );
});

test("React.FunctionComponent is flagged and other namespaces are not", async () => {
  const eslint = eslintForFixtureConfig("eslint.config.js");
  const banned = await eslint.lintFiles([
    join(repoRoot, "fixtures", "bad-react-function-component.tsx"),
  ]);
  const bannedMessages = banned[0]?.messages ?? [];
  assert.ok(
    bannedMessages.some(
      (message) =>
        message.ruleId === "no-restricted-syntax" ||
        message.ruleId === "@typescript-eslint/no-restricted-types",
    ),
    "React.FunctionComponent should be banned",
  );

  const other = await eslint.lintFiles([
    join(repoRoot, "fixtures", "ok-other-function-component.tsx"),
  ]);
  const syntax = (other[0]?.messages ?? []).filter(
    (message) => message.ruleId === "no-restricted-syntax",
  );
  assert.equal(syntax.length, 0);
});

test("React.FC fixture is flagged", async () => {
  const eslint = await eslintForFixtureConfig("eslint.config.js");
  const result = await eslint.lintFiles([
    join(repoRoot, "fixtures", "bad-react-fc.tsx"),
  ]);
  const messages = result[0]?.messages ?? [];
  assert.ok(
    messages.some(
      (message) =>
        message.ruleId === "@typescript-eslint/no-restricted-types" ||
        message.ruleId === "no-restricted-syntax",
    ),
    "bad-react-fc should violate React.FC ban",
  );
});

test("test fixtures: explicit any relaxed and testing-library enforced", async () => {
  const eslint = await eslintForFixtureConfig("eslint.config.js");
  const relaxed = await eslint.lintFiles([
    join(repoRoot, "fixtures", "relaxed-explicit-any.test.tsx"),
  ]);
  assert.equal(
    relaxed[0]?.errorCount,
    0,
    "relaxed-explicit-any.test.tsx should allow any",
  );

  const badTesting = await eslint.lintFiles([
    join(repoRoot, "fixtures", "bad-testing-library.test.tsx"),
  ]);
  const messages = badTesting[0]?.messages ?? [];
  assert.ok(
    messages.some((message) => message.ruleId?.startsWith("testing-library/")),
    "bad-testing-library should violate testing-library rules",
  );
});
