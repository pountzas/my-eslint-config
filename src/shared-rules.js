/**
 * @typedef {import('eslint').Linter.Config} LinterConfig
 */

import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import importPlugin from "eslint-plugin-import";
import globals from "globals";

import { pountzasPlugin } from "./pountzas-plugin.js";

const DEFAULT_IGNORES = [
  "node_modules/**",
  "dist/**",
  "coverage/**",
  ".next/**",
  ".expo/**",
];

export const TYPED_FILE_PATTERNS = ["**/*.{ts,tsx}"];

/** @type {import('eslint').Linter.RuleEntry} */
const IMPORT_NO_EXTRANEOUS_DEPENDENCIES = [
  "error",
  {
    devDependencies: [
      "**/*.{test,spec}.{js,jsx,ts,tsx,mjs}",
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/__tests__/**",
      "**/test/**",
      "**/*.setup.ts",
      "**/*TestExtras.ts",
      "**/.github/**",
      "**/scripts/**",
      "**/*.config.{js,cjs,mjs,ts}",
      "**/eslint.config.{js,cjs,mjs}",
    ],
  },
];

export const IMPORT_PLUGIN = importPlugin;

const TEST_FILE_PATTERNS = [
  "**/*.{test,spec}.{ts,tsx}",
  "**/__tests__/**/*.{ts,tsx}",
];

/** @type {Record<string, import('eslint').Linter.RuleSeverity>} */
export const MANDATORY_ERROR_RULES = {
  "react-hooks/exhaustive-deps": "error",
  "react-hooks/set-state-in-effect": "error",
  "react-hooks/set-state-in-render": "error",
  "react-hooks/refs": "error",
  "react-hooks/static-components": "error",
  "@typescript-eslint/no-explicit-any": "error",
  "@typescript-eslint/no-non-null-assertion": "error",
  "@typescript-eslint/switch-exhaustiveness-check": "error",
  "@typescript-eslint/consistent-type-imports": [
    "error",
    { prefer: "type-imports" },
  ],
};

const REACT_FC_SYNTAX_SELECTORS = [
  {
    selector:
      "TSTypeReference > TSQualifiedName[left.name='React'][right.name='FC']",
    message: "Use a plain function and a props type instead of React.FC.",
  },
  {
    selector:
      "TSTypeReference > TSQualifiedName[left.name='React'][right.name='FunctionComponent']",
    message:
      "Use a plain function and a props type instead of React.FunctionComponent.",
  },
];

const PROMISE_VOID_IN_CALLBACK_SELECTORS = [
  {
    selector:
      "CallExpression[callee.property.name=/^(then|catch|finally)$/] > :matches(ArrowFunctionExpression, FunctionExpression) UnaryExpression[operator='void']",
    message:
      "Do not mark a nested promise with void inside a .then, .catch, or .finally callback. Return the promise so the chain waits for it (this may flag intentional void—prefer return when recovery must finish before the chain continues).",
  },
];

const DIALOG_OPEN_SELECTORS = [
  {
    selector:
      "JSXOpeningElement[name.name='dialog'] > JSXAttribute[name.name='open']",
    message:
      "Do not use the open attribute on <dialog>. Call showModal() on a ref when you need a modal dialog.",
  },
];

export const VACUOUS_TEST_SELECTORS = [
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.name='assert'][callee.computed=false][callee.property.name='ok'][arguments.0.type='Literal'][arguments.0.value=true]",
    message:
      "Do not assert a literal true. Assert the value or output the test is meant to guard.",
  },
  {
    selector:
      "CallExpression[callee.name='expect'][arguments.0.type='Literal'][arguments.0.value=true]",
    message:
      "Do not assert a literal true. Assert the value or output the test is meant to guard.",
  },
];

export const SHARED_TYPED_RULES = {
  ...MANDATORY_ERROR_RULES,
  "@typescript-eslint/explicit-module-boundary-types": "off",
  "@typescript-eslint/consistent-type-definitions": ["error", "type"],
  "@typescript-eslint/restrict-template-expressions": [
    "error",
    { allowNumber: true, allowBoolean: true },
  ],
  "@typescript-eslint/no-misused-promises": [
    "error",
    { checksVoidReturn: { attributes: false } },
  ],
  "@typescript-eslint/no-empty-function": [
    "error",
    { allow: ["arrowFunctions", "methods", "private-constructors"] },
  ],
  "@typescript-eslint/no-unused-vars": [
    "error",
    {
      argsIgnorePattern: "^_",
      varsIgnorePattern: "^_",
      caughtErrorsIgnorePattern: "^_",
    },
  ],
  "@typescript-eslint/no-restricted-types": [
    "error",
    {
      types: {
        "React.FC": {
          message:
            "Use a plain function and a props type instead of React.FC.",
        },
        "React.FunctionComponent": {
          message:
            "Use a plain function and a props type instead of React.FunctionComponent.",
        },
      },
    },
  ],
  "no-restricted-syntax": [
    "error",
    ...REACT_FC_SYNTAX_SELECTORS,
    ...VACUOUS_TEST_SELECTORS,
    ...PROMISE_VOID_IN_CALLBACK_SELECTORS,
    ...DIALOG_OPEN_SELECTORS,
  ],
  "pountzas/no-empty-regex-alternation": "error",
  "@typescript-eslint/no-unsafe-type-assertion": "error",
  "import/no-extraneous-dependencies": IMPORT_NO_EXTRANEOUS_DEPENDENCIES,
};

export const MJS_TEST_FILE_PATTERNS = ["**/*.test.mjs"];

const VACUOUS_AND_REGEX_TEST_RULES = {
  "no-restricted-syntax": ["error", ...VACUOUS_TEST_SELECTORS],
  "pountzas/no-empty-regex-alternation": "error",
};

/**
 * @returns {LinterConfig}
 */
export function createMjsTestFilesBlock() {
  return {
    files: MJS_TEST_FILE_PATTERNS,
    plugins: {
      pountzas: pountzasPlugin,
    },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.node,
    },
    rules: VACUOUS_AND_REGEX_TEST_RULES,
  };
}

/** @type {Record<string, import('eslint').Linter.RuleEntry>} */
const TEST_RELAXATION_RULES = {
  "@typescript-eslint/no-explicit-any": "off",
  "@typescript-eslint/no-unsafe-assignment": "off",
  "@typescript-eslint/no-unsafe-member-access": "off",
  "@typescript-eslint/no-unsafe-call": "off",
  "@typescript-eslint/no-unsafe-return": "off",
  "@typescript-eslint/no-unsafe-argument": "off",
  "@typescript-eslint/no-unsafe-type-assertion": "off",
  "@typescript-eslint/require-await": "off",
};

/**
 * @param {LinterConfig | LinterConfig[] | undefined} configs
 * @returns {Record<string, import('eslint').Linter.RuleEntry>}
 */
export function collectRules(configs) {
  const list = normalizeConfigList(configs);
  /** @type {Record<string, import('eslint').Linter.RuleEntry>} */
  const merged = {};
  for (const entry of list) {
    if (entry.rules) {
      Object.assign(merged, entry.rules);
    }
  }
  return merged;
}

/**
 * @param {Record<string, import('eslint').Linter.RuleEntry>} rules
 * @param {string} name
 * @returns {string | undefined}
 */
export function ruleSeverity(rules, name) {
  const value = rules[name];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }
  return undefined;
}

/**
 * @param {LinterConfig | LinterConfig[] | undefined} configs
 * @returns {LinterConfig[]}
 */
function normalizeConfigList(configs) {
  if (!configs) {
    return [];
  }
  return Array.isArray(configs) ? configs : [configs];
}

/**
 * @param {string} tsconfigRootDir
 * @param {string[]} [extraIgnores]
 */
export function createBaseIgnores(extraIgnores = []) {
  return [...DEFAULT_IGNORES, ...extraIgnores];
}

/**
 * Unused `eslint-disable` comments and blanket disables without rule names.
 * @returns {LinterConfig}
 */
export function createEslintDisableHygieneBlock() {
  return {
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    plugins: {
      "@eslint-community/eslint-comments": eslintComments,
    },
    rules: {
      "@eslint-community/eslint-comments/no-unlimited-disable": "error",
    },
  };
}

/**
 * @param {string} tsconfigRootDir
 * @returns {LinterConfig}
 */
export function createTypedLanguageOptions(tsconfigRootDir) {
  return {
    languageOptions: {
      ecmaVersion: 2020,
      parserOptions: {
        projectService: true,
        tsconfigRootDir,
      },
    },
    settings: {
      react: {
        version: "detect",
      },
    },
  };
}

/**
 * @returns {LinterConfig}
 */
export function createTestFilesBlock(testingLibraryFlatReact) {
  return {
    files: TEST_FILE_PATTERNS,
    extends: [testingLibraryFlatReact],
    rules: TEST_RELAXATION_RULES,
  };
}

