import type { Linter } from "eslint";

export { createReactAppConfig, type AppConfigOptions } from "./react-app.js";
export { createNextAppConfig, type NextAppConfigOptions } from "./next-app.js";
export { createExpoAppConfig } from "./expo-app.js";
export {
  createBoundariesConfig,
  type BoundariesConfigOptions,
  type BoundariesElement,
  type BoundariesElementTypesPolicy,
  type BoundariesEntryPointPolicy,
  type BoundariesSelector,
} from "./boundaries.js";

/** Rules every app factory sets to `error`. */
export const MANDATORY_ERROR_RULES: Record<string, Linter.RuleEntry>;

/** Merges the `rules` of a flat config (or list of configs) into one record. */
export function collectRules(
  configs: Linter.Config | Linter.Config[] | undefined,
): Record<string, Linter.RuleEntry>;

/** Reads a rule's severity (`"off"`, `"warn"`, `"error"`) when it is given as a string or a string-first tuple; returns `undefined` otherwise. */
export function ruleSeverity(
  rules: Record<string, Linter.RuleEntry>,
  name: string,
): string | undefined;
