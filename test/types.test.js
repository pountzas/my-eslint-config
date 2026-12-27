import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const tscBin = join(repoRoot, "node_modules", "typescript", "bin", "tsc");

/** Every public entry point, with the names it must export to consumers. */
const ENTRY_POINTS = {
  "@pountzas/eslint-config": [
    "createReactAppConfig",
    "createNextAppConfig",
    "createExpoAppConfig",
    "createBoundariesConfig",
    "MANDATORY_ERROR_RULES",
    "collectRules",
    "ruleSeverity",
  ],
  "@pountzas/eslint-config/react-app": ["createReactAppConfig"],
  "@pountzas/eslint-config/next-app": ["createNextAppConfig"],
  "@pountzas/eslint-config/expo-app": ["createExpoAppConfig"],
  "@pountzas/eslint-config/boundaries": ["createBoundariesConfig"],
};

/**
 * Builds a throwaway consumer project whose node_modules holds only the
 * package's published files (`files` in package.json), so the check sees what
 * npm would ship.
 */
function writeConsumer() {
  const dir = mkdtempSync(join(tmpdir(), "eslint-config-types-"));
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  const installed = join(dir, "node_modules", "@pountzas", "eslint-config");
  mkdirSync(installed, { recursive: true });
  cpSync(join(repoRoot, "package.json"), join(installed, "package.json"));
  for (const entry of pkg.files) {
    cpSync(join(repoRoot, entry), join(installed, entry), { recursive: true });
  }
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  for (const dep of ["eslint", "typescript"]) {
    symlinkSync(
      join(repoRoot, "node_modules", dep),
      join(dir, "node_modules", dep),
      "dir",
    );
  }

  const imports = Object.entries(ENTRY_POINTS)
    .map(
      ([specifier, names], i) =>
        `import * as entry${i} from ${JSON.stringify(specifier)};\n` +
        names
          .map((name) => `void (entry${i}.${name} satisfies unknown);`)
          .join("\n"),
    )
    .join("\n");

  writeFileSync(
    join(dir, "eslint.config.ts"),
    `import type { Linter } from "eslint";
${imports}
import { createExpoAppConfig, createNextAppConfig, createReactAppConfig, createBoundariesConfig } from "@pountzas/eslint-config";

const expo: Linter.Config[] = createExpoAppConfig({
  tsconfigRootDir: ".",
  extraIgnores: ["dist/**"],
});
const react: Linter.Config[] = createReactAppConfig({ tsconfigRootDir: "." });
const next: Linter.Config[] = createNextAppConfig({
  tsconfigRootDir: ".",
  nextRootDir: ".",
});
const boundaries: Linter.Config = createBoundariesConfig({
  tsconfigRootDir: ".",
  files: ["src/**"],
  elements: [
    { type: "feature", pattern: "src/features/*" },
    {
      type: "module",
      pattern: "src/*",
      basePattern: "packages/*",
      baseCapture: ["pkg"],
      partialMatch: false,
      stopMatching: true,
      exclusive: false,
    },
  ],
  policies: [{ from: "feature", allow: ["shared"] }],
  entryPoints: [{ target: "feature", allow: "index.ts" }],
});

// @ts-expect-error tsconfigRootDir is required
createExpoAppConfig({});
// @ts-expect-error nextRootDir is required
createNextAppConfig({ tsconfigRootDir: "." });
// @ts-expect-error extraIgnores must be a string array
createReactAppConfig({ tsconfigRootDir: ".", extraIgnores: "dist" });

export default [...expo, ...react, ...next, boundaries];
`,
  );
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        strict: true,
        noEmit: true,
        types: [],
      },
      files: ["eslint.config.ts"],
    }),
  );
  return dir;
}

test("published package typechecks a consumer eslint.config.ts", () => {
  const dir = writeConsumer();
  try {
    const result = spawnSync(process.execPath, [tscBin, "-p", dir], {
      cwd: dir,
      encoding: "utf8",
    });
    assert.equal(
      result.status,
      0,
      `tsc failed:\n${result.stdout}\n${result.stderr}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ruleSeverity docs promise string severities only", () => {
  const dts = readFileSync(join(repoRoot, "src", "index.d.ts"), "utf8");
  const doc = dts.slice(0, dts.indexOf("export function ruleSeverity"));
  const ruleSeverityDoc = doc.slice(doc.lastIndexOf("/**"));
  assert.doesNotMatch(ruleSeverityDoc, /numeric/, "ruleSeverity returns undefined for numeric severities");
  assert.match(ruleSeverityDoc, /"off".*"warn".*"error"/s);
});
