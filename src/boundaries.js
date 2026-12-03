import boundariesPlugin from "eslint-plugin-boundaries";

/**
 * Wires eslint-plugin-boundaries with app-specific maps.
 * @param {{
 *   files: string | string[],
 *   elements: import('eslint-plugin-boundaries').Boundaries.Element[],
 *   policies: import('eslint-plugin-boundaries').Boundaries.Policy[],
 *   entryPoints: import('eslint-plugin-boundaries').Boundaries.Policy[],
 * }} options
 * @returns {import('eslint').Linter.Config}
 */
export function createBoundariesConfig({
  files,
  elements,
  policies,
  entryPoints,
}) {
  return {
    files: Array.isArray(files) ? files : [files],
    plugins: {
      boundaries: boundariesPlugin,
    },
    settings: {
      "boundaries/elements": elements,
    },
    rules: {
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: policies,
        },
      ],
      "boundaries/entry-point": [
        "error",
        {
          default: "disallow",
          rules: entryPoints,
        },
      ],
    },
  };
}