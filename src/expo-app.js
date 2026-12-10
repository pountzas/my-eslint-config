import { createRequire } from "node:module";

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

/**
 * eslint-plugin-react (pulled in by eslint-config-expo) calls the
 * `context.getFilename()` API that ESLint 10 removed, so the Expo preset
 * crashes while linting under ESLint 10. Fail early with a clear message.
 */
function assertSupportedEslintVersion() {
  const { version } = require("eslint/package.json");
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

