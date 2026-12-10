import type { Linter } from "eslint";
import type { NextAppConfigOptions } from "./types.js";

export type { NextAppConfigOptions } from "./types.js";

/**
 * Flat ESLint preset for Next.js apps using @next/eslint-plugin-next directly.
 */
export function createNextAppConfig(options: NextAppConfigOptions): Linter.Config[];
