import type { Linter } from "eslint";
import type { AppConfigOptions } from "./types.js";

export type { AppConfigOptions } from "./types.js";

/** Flat ESLint preset for Expo apps. */
export function createExpoAppConfig(options: AppConfigOptions): Linter.Config[];
