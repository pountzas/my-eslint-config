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

const expoConfigs = Array.isArray(expo) ? expo : [expo];

/**
 * Flat ESLint preset for Expo apps.
 * @param {{ tsconfigRootDir: string, extraIgnores?: string[] }} options
 */
export function createExpoAppConfig({ tsconfigRootDir, extraIgnores = [] }) {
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
