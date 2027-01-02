import { join } from "node:path";

import boundariesPlugin from "eslint-plugin-boundaries";

const ENTITY_KEYS = ["element", "file", "module"];

/**
 * eslint-plugin-boundaries v7 deprecates the `element-types` and `entry-point`
 * rules in favour of `boundaries/dependencies`, and prints a warning for each
 * use of them (and for the string selectors and bare `allow` lists they take).
 * Both rules are exactly the dependencies rule with different options, so the
 * plugin registered here serves the old rule IDs from the dependencies rule.
 * Existing disable comments for `boundaries/element-types` and
 * `boundaries/entry-point` keep working, nothing deprecated runs, and
 * the options below are the non-deprecated shape.
 */
const dependenciesRule = boundariesPlugin.rules.dependencies;
const plugin = {
  ...boundariesPlugin,
  rules: {
    ...boundariesPlugin.rules,
    "element-types": dependenciesRule,
    "entry-point": dependenciesRule,
  },
};

const toArray = (value) => (Array.isArray(value) ? value : [value]);

/** @param {unknown} selector legacy string/object selector or entity selector */
function toEntitySelector(selector) {
  if (typeof selector === "string") {
    return { element: { type: selector } };
  }
  if (
    selector &&
    typeof selector === "object" &&
    ENTITY_KEYS.some((key) => key in selector)
  ) {
    return selector;
  }
  return { element: selector };
}

/** @param {unknown} selectors one selector or a list of them */
function toEntitySelectors(selectors) {
  return toArray(selectors).map(toEntitySelector);
}

function withMessage(policy, base) {
  return policy.message === undefined ? base : { ...base, message: policy.message };
}

/** `element-types` policy: from/allow/disallow selectors -> dependencies policy. */
function toDependenciesPolicy(policy) {
  const converted = {};
  if (policy.from !== undefined) converted.from = toEntitySelectors(policy.from);
  for (const effect of ["allow", "disallow"]) {
    if (policy[effect] !== undefined) {
      converted[effect] = { to: toEntitySelectors(policy[effect]) };
    }
  }
  if (policy.importKind !== undefined) {
    converted.dependency = { kind: policy.importKind };
  }
  return withMessage(policy, converted);
}

/** `entry-point` policy: target + allowed entry file patterns -> dependencies policy. */
function toEntryPointPolicy(policy) {
  const converted = { to: toEntitySelectors(policy.target) };
  for (const effect of ["allow", "disallow"]) {
    if (policy[effect] !== undefined) {
      converted[effect] = {
        to: { element: { fileInternalPath: policy[effect] } },
      };
    }
  }
  if (policy.importKind !== undefined) {
    converted.dependency = { kind: policy.importKind };
  }
  return withMessage(policy, converted);
}

/**
 * `settings["import/resolver"]` for eslint-module-utils / boundaries import resolution.
 * @param {string | undefined} tsconfigRootDir
 * @returns {Record<string, unknown>}
 */
function importResolverSettings(tsconfigRootDir) {
  if (!tsconfigRootDir) {
    return { typescript: true };
  }
  return {
    typescript: {
      alwaysTryTypes: true,
      project: join(tsconfigRootDir, "tsconfig.json"),
    },
  };
}

/**
 * Wires eslint-plugin-boundaries with app-specific maps.
 * @param {{
 *   files: string | string[],
 *   elements: import('eslint-plugin-boundaries').Boundaries.Element[],
 *   policies: object[],
 *   entryPoints: object[],
 *   tsconfigRootDir?: string,
 * }} options
 * @returns {import('eslint').Linter.Config}
 */
export function createBoundariesConfig({
  files,
  elements,
  policies,
  entryPoints,
  tsconfigRootDir,
}) {
  return {
    files: Array.isArray(files) ? files : [files],
    plugins: {
      boundaries: plugin,
    },
    settings: {
      "boundaries/elements": elements,
      "import/resolver": importResolverSettings(tsconfigRootDir),
    },
    rules: {
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          policies: policies.map(toDependenciesPolicy),
        },
      ],
      "boundaries/entry-point": [
        "error",
        {
          default: "disallow",
          policies: entryPoints.map(toEntryPointPolicy),
        },
      ],
    },
  };
}
