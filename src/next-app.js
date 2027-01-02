import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import globals from "globals";
import tseslint from "typescript-eslint";

import {
  TYPED_FILE_PATTERNS,
  createBaseIgnores,
  createEslintDisableHygieneBlock,
  createMjsTestFilesBlock,
  createTestFilesBlock,
  createTypedLanguageOptions,
  IMPORT_PLUGIN,
  SHARED_TYPED_RULES,
} from "./shared-rules.js";
import { pountzasPlugin } from "./pountzas-plugin.js";

/**
 * Flat ESLint preset for Next.js apps using @next/eslint-plugin-next directly.
 * @param {{ tsconfigRootDir: string, nextRootDir: string, extraIgnores?: string[] }} options
 */
export function createNextAppConfig({
  tsconfigRootDir,
  nextRootDir,
  extraIgnores = [],
}) {
  const typedLanguage = createTypedLanguageOptions(tsconfigRootDir);

  return defineConfig(
    globalIgnores(createBaseIgnores(extraIgnores)),
    createEslintDisableHygieneBlock(),
    {
      files: TYPED_FILE_PATTERNS,
      plugins: {
        pountzas: pountzasPlugin,
        import: IMPORT_PLUGIN,
      },
      extends: [
        js.configs.recommended,
        ...tseslint.configs.strictTypeChecked,
        ...tseslint.configs.stylisticTypeChecked,
        react.configs.flat["jsx-runtime"],
        reactHooks.configs.flat.recommended,
        jsxA11y.flatConfigs.strict,
        nextPlugin.configs["core-web-vitals"],
      ],
      languageOptions: {
        ...typedLanguage.languageOptions,
        globals: {
          ...globals.browser,
          ...globals.node,
        },
      },
      settings: {
        ...typedLanguage.settings,
        next: {
          rootDir: nextRootDir,
        },
      },
      rules: SHARED_TYPED_RULES,
    },
    createTestFilesBlock(testingLibrary.configs["flat/react"]),
    createMjsTestFilesBlock(),
  );
}

