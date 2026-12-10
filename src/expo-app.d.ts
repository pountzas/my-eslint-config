import type { Linter } from "eslint";
import type { AppConfigOptions } from "./types.js";

export type { AppConfigOptions } from "./types.js";

/**
 * Flat ESLint preset for Expo apps. Requires ESLint 9; throws when called
 * with ESLint 10 or newer.
 */
export function createExpoAppConfig(options: AppConfigOptions): Linter.Config[];
