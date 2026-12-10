import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { defineConfig, globalIgnores } from "eslint/config";
import expo from "eslint-config-expo/flat.js";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import tseslint from "typescript-eslint";

import {
  TYPED_FILE_PATTERNS,
  createBaseIgnores,
  createTestFilesBlock,
  createTypedLanguageOptions,
  SHARED_TYPED_RULES,
} from "./shared-rules.js";

/**
 * eslint-config-expo bundles react-hooks v5; strip it so v7 flat.recommended can register.
 * @param {import('eslint').Linter.Config} entry
 */
function withoutBundledReactHooks(entry) {
  if (!entry || typeof entry !== "object") {
    return entry;
  }
  const stripped = { ...entry };
  if (stripped.plugins) {
    const plugins = { ...stripped.plugins };
    delete plugins["react-hooks"];
    stripped.plugins = Object.keys(plugins).length > 0 ? plugins : undefined;
  }
  if (stripped.rules) {
    const rules = { ...stripped.rules };
    for (const ruleId of Object.keys(rules)) {
      if (ruleId.startsWith("react-hooks/")) {
        delete rules[ruleId];
      }
    }
    stripped.rules = Object.keys(rules).length > 0 ? rules : undefined;
  }
  return stripped;
}

const require = createRequire(import.meta.url);

/** @param {string} packageJsonPath */
function readPackageJson(packageJsonPath) {
  try {
    return JSON.parse(readFileSync(packageJsonPath, "utf8"));
  } catch {
    return undefined;
  }
}

/**
 * Walks up from a file (usually the running `eslint` binary) to the nearest
 * package.json whose name is "eslint".
 * @param {string | undefined} entryPath
 */
function eslintVersionFromEntry(entryPath) {
  if (!entryPath) {
    return undefined;
  }
  let dir;
  try {
    dir = dirname(realpathSync(entryPath));
  } catch {
    return undefined;
  }
  for (;;) {
    const pkg = readPackageJson(join(dir, "package.json"));
    if (pkg?.name === "eslint" && typeof pkg.version === "string") {
      return pkg.version;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      return undefined;
    }
    dir = parent;
  }
}

/** @param {string} fromDir */
function eslintVersionResolvedFrom(fromDir) {
  try {
    const resolved = createRequire(join(fromDir, "package.json")).resolve(
      "eslint/package.json",
    );
    return readPackageJson(resolved)?.version;
  } catch {
    return undefined;
  }
}

/**
 * Version of the ESLint that is running, not the one installed next to this
 * preset. In a workspace the preset can be hoisted next to a root ESLint 10
 * while a sub-package runs its own ESLint 9, so the lookup order is:
 * 1. the running binary (`process.argv[1]`, symlinks resolved),
 * 2. ESLint resolved from the current working directory,
 * 3. ESLint resolved from this preset (last fallback).
 */
function detectRunningEslintVersion() {
  return (
    eslintVersionFromEntry(process.argv[1]) ??
    eslintVersionResolvedFrom(process.cwd()) ??
    require("eslint/package.json").version
  );
}

/**
 * eslint-plugin-react (pulled in by eslint-config-expo) calls the
 * `context.getFilename()` API that ESLint 10 removed, so the Expo preset
 * crashes while linting under ESLint 10. Fail early with a clear message.
 */
function assertSupportedEslintVersion() {
  const version = detectRunningEslintVersion();
  const major = Number.parseInt(version, 10);
  if (major >= 10) {
    throw new Error(
      `@pountzas/eslint-config: createExpoAppConfig does not support ESLint ${version}. ` +
        "The Expo preset depends on eslint-plugin-react, which crashes on ESLint 10. " +
        "Use ESLint 9 (^9.22.0) for Expo apps; the React and Next.js presets support ESLint 10.",
    );
  }
}

const expoConfigs = (Array.isArray(expo) ? expo : [expo]).map(
  withoutBundledReactHooks,
);

/**
 * Flat ESLint preset for Expo apps.
 * @param {{ tsconfigRootDir: string, extraIgnores?: string[] }} options
 */
export function createExpoAppConfig({ tsconfigRootDir, extraIgnores = [] }) {
  assertSupportedEslintVersion();
  const typedLanguage = createTypedLanguageOptions(tsconfigRootDir);

  return defineConfig(
    globalIgnores(createBaseIgnores(extraIgnores)),
    ...expoConfigs,
    {
      files: TYPED_FILE_PATTERNS,
      extends: [
        ...tseslint.configs.strictTypeChecked,
        ...tseslint.configs.stylisticTypeChecked,
        reactHooks.configs.flat.recommended,
      ],
      languageOptions: typedLanguage.languageOptions,
      settings: typedLanguage.settings,
      rules: SHARED_TYPED_RULES,
    },
    createTestFilesBlock(testingLibrary.configs["flat/react"]),
  );
}

