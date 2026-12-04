import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { globSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-.]+)?(?:\+[0-9A-Za-z-.]+)?$/;

test("package.json is ready for semantic-release on npm", () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  assert.ok(
    pkg.version === "0.0.0-development" || SEMVER.test(pkg.version),
    `version must be 0.0.0-development or semver, got ${pkg.version}`,
  );
  assert.equal(pkg.peerDependencies.eslint, "^9.22.0 || ^10");
  assert.equal(pkg.scripts.test, "node --test test/**/*.test.js");
  assert.ok(
    pkg.devDependencies["conventional-changelog-conventionalcommits"],
    "conventionalcommits preset parser must be installed",
  );
  assert.deepEqual(pkg.publishConfig, {
    access: "public",
    provenance: false,
  });
  assert.equal(
    pkg.repository.url,
    "https://github.com/pountzas/my-eslint-config.git",
  );
  assert.deepEqual(pkg.files.sort(), ["LICENSE", "README.md", "src"].sort());
  const shippedTests = globSync("src/**/*.test.js");
  assert.equal(shippedTests.length, 0, "src must not ship package tests");
  assert.ok(existsSync("test/factories.test.js"));
});

test(".releaserc.json targets main with npm and github plugins", () => {
  const config = JSON.parse(
    readFileSync(join(repoRoot, ".releaserc.json"), "utf8"),
  );
  assert.deepEqual(config.branches, ["main"]);
  const plugins = config.plugins.map((entry) =>
    Array.isArray(entry) ? entry[0] : entry,
  );
  assert.ok(plugins.includes("@semantic-release/npm"));
  assert.ok(plugins.includes("@semantic-release/github"));
  assert.equal(pluginPreset(config, "@semantic-release/commit-analyzer"), "conventionalcommits");
  assert.equal(
    pluginPreset(config, "@semantic-release/release-notes-generator"),
    "conventionalcommits",
  );
});

/**
 * @param {{ plugins: Array<string | [string, { preset?: string }]> }} config
 * @param {string} name
 */
function pluginPreset(config, name) {
  const entry = config.plugins.find(
    (item) => Array.isArray(item) && item[0] === name,
  );
  if (!Array.isArray(entry)) {
    return undefined;
  }
  return entry[1]?.preset;
}
