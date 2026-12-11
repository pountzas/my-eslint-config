import type { Linter } from "eslint";
import type { AppConfigOptions } from "./types.js";

export type { AppConfigOptions } from "./types.js";

/**
 * Flat ESLint preset for Vite and Tauri web UIs.
 */
export function createReactAppConfig(options: AppConfigOptions): Linter.Config[];
