import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { defineConfig, globalIgnores } from "eslint/config";
import expo from "eslint-config-expo/flat.js";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import tseslint from "typescript-eslint";

import {
  TYPED_FILE_PATTERNS,
  createBaseIgnores,
  createEslintDisableHygieneBlock,
  createMjsTestFilesBlock,
  createTestFilesBlock,
  createTypedLanguageOptions,
  SHARED_TYPED_RULES,
} from "./shared-rules.js";
import { pountzasPlugin } from "./pountzas-plugin.js";

/**
 * eslint-config-expo registers react-hooks; strip it so hooks v7 flat.recommended can register.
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

/** Used when React cannot be resolved from the consumer's project. */
const FALLBACK_REACT_VERSION = "19.0";

/**
 * Reads the React version installed in the consumer's project. eslint-plugin-react
 * only runs its version detection (which calls the `context.getFilename()` API
 * that ESLint 10 removed) when `settings.react.version` is "detect", so the Expo
 * factory passes this explicit version instead.
 * @param {string} tsconfigRootDir
 */
function resolveReactVersion(tsconfigRootDir) {
  try {
    const require = createRequire(join(tsconfigRootDir, "package.json"));
    const { version } = JSON.parse(
      readFileSync(require.resolve("react/package.json"), "utf8"),
    );
    return typeof version === "string" ? version : FALLBACK_REACT_VERSION;
  } catch {
    return FALLBACK_REACT_VERSION;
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
  const typedLanguage = createTypedLanguageOptions(tsconfigRootDir);

  return defineConfig(
    globalIgnores(createBaseIgnores(extraIgnores)),
    createEslintDisableHygieneBlock(),
    ...expoConfigs,
    {
      files: TYPED_FILE_PATTERNS,
      plugins: {
        pountzas: pountzasPlugin,
      },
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
    createMjsTestFilesBlock(),
    {
      settings: {
        react: { version: resolveReactVersion(tsconfigRootDir) },
      },
    },
  );
}

