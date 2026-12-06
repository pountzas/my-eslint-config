import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import semver from "semver";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const MIN_HANDLEBARS = "4.7.10";
const MIN_BOUNDARIES = "7.4.5";

const isAtLeast = (version, minimum) => semver.gte(version, minimum);

test("shipped dependency tree has no handlebars older than 4.7.10", () => {
  const lock = JSON.parse(
    readFileSync(join(repoRoot, "package-lock.json"), "utf8"),
  );
  const shipped = Object.entries(lock.packages).filter(
    ([path, entry]) =>
      path.endsWith("node_modules/handlebars") && !entry.dev,
  );
  assert.ok(shipped.length > 0, "handlebars is expected in the shipped tree");
  for (const [path, entry] of shipped) {
    assert.ok(
      isAtLeast(entry.version, MIN_HANDLEBARS),
      `${path} resolves ${entry.version}, needs >=${MIN_HANDLEBARS} (GHSA-3mfm-83xf-c92r)`,
    );
  }
});

test("whole lockfile resolves handlebars >=4.7.10, dev tools included", () => {
  const lock = JSON.parse(
    readFileSync(join(repoRoot, "package-lock.json"), "utf8"),
  );
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path.endsWith("node_modules/handlebars")) continue;
    assert.ok(
      isAtLeast(entry.version, MIN_HANDLEBARS),
      `${path} resolves ${entry.version}, needs >=${MIN_HANDLEBARS}`,
    );
  }
});

test("eslint-plugin-boundaries range cannot resolve a handlebars-vulnerable release", () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  const range = pkg.dependencies["eslint-plugin-boundaries"];
  assert.ok(semver.validRange(range), `${range} must be a valid semver range`);
  assert.ok(
    semver.subset(range, `>=${MIN_BOUNDARIES}`),
    `range ${range} must not admit anything below ${MIN_BOUNDARIES}, in any alternative`,
  );
});

test("the range check rejects alternatives that admit the old releases", () => {
  assert.ok(semver.subset("^7.4.5", `>=${MIN_BOUNDARIES}`));
  assert.ok(!semver.subset("^7.4.5 || ^5.0.1", `>=${MIN_BOUNDARIES}`));
  assert.ok(!semver.subset("^7.0.0", `>=${MIN_BOUNDARIES}`));
});

test("boundaries helper still reports violations on the bumped plugin", async () => {
  const { ESLint } = await import("eslint");
  const { createBoundariesConfig } = await import("../src/boundaries.js");
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(join(tmpdir(), "boundaries-"));
  const write = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  write("src/features/a/index.js", "export const a = 1;\n");
  write("src/features/a/internal.js", "export const i = 1;\n");
  write(
    "src/features/b/index.js",
    'import { i } from "../a/internal.js";\nexport const b = i;\n',
  );
  write("src/shared/s.js", "export const s = 1;\n");
  write(
    "src/shared/bad.js",
    'import { b } from "../features/b/index.js";\nexport const y = b;\n',
  );
  const block = createBoundariesConfig({
    files: ["src/**/*.js"],
    elements: [
      { type: "feature", pattern: "src/features/*", capture: ["name"] },
      { type: "shared", pattern: "src/shared" },
    ],
    policies: [
      { from: "feature", allow: ["shared", "feature"] },
      { from: "shared", allow: ["shared"] },
    ],
    entryPoints: [{ target: "feature", allow: "index.js" }],
  });
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      { files: ["**/*.js"], languageOptions: { sourceType: "module" } },
      block,
    ],
  });
  const results = await eslint.lintFiles(["src"]);
  const withPosixSeparators = (filePath) => filePath.replaceAll("\\", "/");
  const byFile = (suffix) =>
    results
      .filter((r) =>
        withPosixSeparators(r.filePath).endsWith(withPosixSeparators(suffix)),
      )
      .flatMap((r) => r.messages.map((m) => m.ruleId));
  assert.ok(byFile("features/b/index.js").includes("boundaries/entry-point"));
  assert.ok(byFile("shared/bad.js").includes("boundaries/element-types"));
  assert.deepEqual(byFile("features/a/index.js"), []);
});
