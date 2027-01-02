import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import semver from "semver";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));

const EXPO_RANGE = "^58.0.4";
const NESTED_HOOKS_PATH =
  "node_modules/eslint-config-expo/node_modules/eslint-plugin-react-hooks";

test("package.json depends on eslint-config-expo 58.x for SDK 58 apps", () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  assert.equal(pkg.dependencies["eslint-config-expo"], EXPO_RANGE);
});

test("lockfile resolves eslint-config-expo to 58.x", () => {
  const lock = JSON.parse(
    readFileSync(join(repoRoot, "package-lock.json"), "utf8"),
  );
  const expo = lock.packages["node_modules/eslint-config-expo"];
  assert.ok(expo, "eslint-config-expo must appear in package-lock.json");
  assert.ok(
    semver.satisfies(expo.version, "^58.0.0"),
    `eslint-config-expo resolves to ${expo.version}, expected 58.x`,
  );
});

test("lockfile does not nest react-hooks v5 under eslint-config-expo", () => {
  const lock = JSON.parse(
    readFileSync(join(repoRoot, "package-lock.json"), "utf8"),
  );
  const nested = lock.packages[NESTED_HOOKS_PATH];
  if (!nested) {
    return;
  }
  assert.ok(
    semver.gte(nested.version, "7.0.0"),
    `${NESTED_HOOKS_PATH} resolves ${nested.version}, expected >=7 or absent`,
  );
  assert.ok(
    !semver.satisfies(nested.version, "^5.0.0"),
    `${NESTED_HOOKS_PATH} must not resolve react-hooks 5.x`,
  );
});

test("CI runs npm test with TypeScript 6.0.x installed", () => {
  const ci = readFileSync(
    join(repoRoot, ".github", "workflows", "ci.yml"),
    "utf8",
  );
  assert.match(
    ci,
    /typescript-6:\s*\n/,
    "ci.yml must define a typescript-6 job",
  );
  const job = ci.slice(ci.indexOf("typescript-6:"));
  assert.match(
    job,
    /npm install --no-save(?: --legacy-peer-deps)? typescript@~6\.0\.3/,
    "typescript-6 job must install typescript@~6.0.3",
  );
  assert.match(job, /npx tsc --version/);
  assert.match(job, /npm test/);
});