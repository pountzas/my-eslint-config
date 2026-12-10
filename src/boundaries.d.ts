import type { Linter } from "eslint";
import type { BoundariesConfigOptions } from "./types.js";

export type {
  BoundariesConfigOptions,
  BoundariesElement,
  BoundariesElementTypesPolicy,
  BoundariesEntryPointPolicy,
  BoundariesSelector,
} from "./types.js";

/**
 * Wires eslint-plugin-boundaries with app-specific maps. Returns one config
 * object; put it in the flat config array instead of spreading it.
 */
export function createBoundariesConfig(
  options: BoundariesConfigOptions,
): Linter.Config;
