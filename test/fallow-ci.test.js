import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));

test("package.json pins fallow and exposes a dead-code script", () => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  assert.ok(pkg.devDependencies?.fallow, "fallow must be a devDependency");
  assert.match(
    pkg.devDependencies.fallow,
    /^\d+\.\d+\.\d+$/,
    "fallow devDependency must be pinned to an exact semver",
  );
  assert.equal(
    pkg.scripts?.fallow,
    "fallow dead-code",
    'scripts.fallow must run "fallow dead-code"',
  );
});

test("fallow.toml ignores semantic-release preset package", () => {
  const toml = readFileSync(join(repoRoot, "fallow.toml"), "utf8");
  assert.match(
    toml,
    /ignoreDependencies\s*=\s*\[[^\]]*conventional-changelog-conventionalcommits/,
    "fallow.toml must ignore conventional-changelog-conventionalcommits",
  );
  assert.match(toml, /fixtures\/\*\*/);
  assert.match(toml, /"react"/);
});

test("CI ci job runs fallow dead-code after install", () => {
  const ci = readFileSync(
    join(repoRoot, ".github", "workflows", "ci.yml"),
    "utf8",
  );
  const eslint10Start = ci.indexOf("eslint-10:");
  assert.ok(eslint10Start > 0, "ci.yml must define eslint-10 job");
  const job = ci.slice(0, eslint10Start);
  const installPos = job.indexOf("npm ci");
  const fallowPos = job.search(/npm run fallow -- --fail-on-findings/);
  assert.ok(installPos >= 0, "ci job must run npm ci");
  assert.ok(
    fallowPos > installPos,
    "ci job must run fallow with --fail-on-findings after npm ci",
  );
});