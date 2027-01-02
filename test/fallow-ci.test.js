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

function stripTomlComment(line) {
  let inString = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && line[i - 1] !== "\\") {
      inString = !inString;
    }
    if (char === "#" && !inString) {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseTomlStringArray(toml, key) {
  const active = toml
    .split(/\r?\n/)
    .map(stripTomlComment)
    .join("\n");
  const match = active.match(new RegExp(`${key}\\s*=\\s*\\[([\\s\\S]*?)\\]`));
  if (!match) {
    return [];
  }
  return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]);
}

function yamlIfCondition(step) {
  const match = step.match(/^\s+if:\s*(.+)$/m);
  if (!match) {
    return "";
  }
  return match[1].replace(/\s+#.*$/, "").trim();
}

function fallowStepIsEnabled(jobText) {
  const normalized = jobText.replace(/\r\n/g, "\n");
  const match = normalized.match(
    /- name: Fallow dead-code\n((?:[ \t]+.+\n)+)/,
  );
  if (!match) {
    return false;
  }
  const step = match[1];
  const condition = yamlIfCondition(step);
  if (condition === "false" || /^\$\{\{\s*false\s*\}\}$/.test(condition)) {
    return false;
  }
  return /run:\s*npm run fallow -- --fail-on-findings/.test(step);
}

test("commented-out fallow.toml ignores are not treated as active", () => {
  const commented = readFileSync(join(repoRoot, "fallow.toml"), "utf8")
    .split(/\r?\n/)
    .map((line) => `# ${line}`)
    .join("\n");
  assert.deepEqual(parseTomlStringArray(commented, "ignoreDependencies"), []);
  assert.deepEqual(parseTomlStringArray(commented, "ignorePatterns"), []);
});

test("fallow.toml ignores semantic-release preset package", () => {
  const toml = readFileSync(join(repoRoot, "fallow.toml"), "utf8");
  const ignoreDependencies = parseTomlStringArray(toml, "ignoreDependencies");
  const ignorePatterns = parseTomlStringArray(toml, "ignorePatterns");
  assert.ok(
    ignoreDependencies.includes("conventional-changelog-conventionalcommits"),
    "fallow.toml must ignore conventional-changelog-conventionalcommits",
  );
  assert.ok(ignorePatterns.includes("fixtures/**"));
  assert.ok(ignoreDependencies.includes("react"));
});

test("disabled Fallow CI step is not treated as runnable", () => {
  const disabled = [
    "      - name: Fallow dead-code",
    "        if: false",
    "        run: npm run fallow -- --fail-on-findings",
    "",
  ].join("\n");
  assert.equal(fallowStepIsEnabled(disabled), false);
});

test("Fallow CI step disabled with a trailing comment is not treated as runnable", () => {
  const disabled = [
    "      - name: Fallow dead-code",
    "        if: false # disabled",
    "        run: npm run fallow -- --fail-on-findings",
    "",
  ].join("\n");
  assert.equal(fallowStepIsEnabled(disabled), false);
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
  assert.equal(
    fallowStepIsEnabled(job),
    true,
    "ci job must keep the Fallow dead-code step enabled",
  );
});