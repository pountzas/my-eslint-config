import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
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
 * Flat ESLint preset for Vite and Tauri web UIs.
 * @param {{ tsconfigRootDir: string, extraIgnores?: string[] }} options
 */
export function createReactAppConfig({ tsconfigRootDir, extraIgnores = [] }) {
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
        reactRefresh.configs.vite,
        jsxA11y.flatConfigs.strict,
      ],
      languageOptions: {
        ...typedLanguage.languageOptions,
        globals: globals.browser,
      },
      settings: typedLanguage.settings,
      rules: SHARED_TYPED_RULES,
    },
    createTestFilesBlock(testingLibrary.configs["flat/react"]),
    createMjsTestFilesBlock(),
  );
}


