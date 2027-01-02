import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { ESLint } from "eslint";

import { createExpoAppConfig } from "../src/expo-app.js";
import { createNextAppConfig } from "../src/next-app.js";
import { createReactAppConfig } from "../src/react-app.js";

const FACTORIES = [
  {
    name: "react",
    config: (root) => createReactAppConfig({ tsconfigRootDir: root }),
  },
  {
    name: "next",
    config: (root) =>
      createNextAppConfig({ tsconfigRootDir: root, nextRootDir: root }),
  },
  {
    name: "expo",
    config: (root) => createExpoAppConfig({ tsconfigRootDir: root }),
  },
];

/**
 * @param {string} root
 * @param {import('eslint').Linter.Config[]} preset
 * @param {string[]} lintTargets
 */
async function lintProject(root, preset, lintTargets) {
  const eslint = new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: preset,
    cache: false,
  });
  return eslint.lintFiles(lintTargets);
}

/**
 * @param {import('eslint').ESLint.LintResult[]} results
 * @param {string} ruleId
 */
function messagesForRule(results, ruleId) {
  return results.flatMap((file) =>
    (file.messages ?? []).filter((message) => message.ruleId === ruleId),
  );
}

/** @param {import('eslint').ESLint.LintResult[]} results */
function fatalMessages(results) {
  return results.flatMap((file) =>
    (file.messages ?? []).filter((message) => message.fatal === true),
  );
}

/** @param {string} root @param {string} packageName */
function stubInstalledPackage(root, packageName) {
  const segments = packageName.split("/");
  const pkgDir = join(root, "node_modules", ...segments);
  mkdirSync(pkgDir, { recursive: true });
  writeFileSync(
    join(pkgDir, "package.json"),
    JSON.stringify({ name: packageName, version: "1.0.0", type: "module" }),
  );
  writeFileSync(
    join(pkgDir, "index.js"),
    "export default function stub() { return \"x\"; }\n",
  );
}

/** @param {string} root */
function stubVitestPackage(root) {
  stubInstalledPackage(root, "vitest");
  writeFileSync(
    join(root, "node_modules", "vitest", "config.js"),
    "export function defineConfig(config) { return config; }\n",
  );
}

function writeMinimalProject(root) {
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify(
      {
        name: "extraneous-fixture",
        type: "module",
        devDependencies: { vitest: "3.0.0" },
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(root, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        jsx: "preserve",
        module: "ESNext",
        moduleResolution: "bundler",
        noEmit: true,
      },
      include: ["**/*.ts", "**/*.tsx"],
    }),
  );
  mkdirSync(join(root, "src"), { recursive: true });
}

for (const factory of FACTORIES) {
  test(`${factory.name} reports extraneous production import`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-bad-"));
    try {
      writeMinimalProject(root);
      stubInstalledPackage(root, "left-pad");
      writeFileSync(
        join(root, "src", "bad.ts"),
        'import leftPad from "left-pad";\nexport const x: string = leftPad("a", 2);\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/bad.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.ok(hits.length > 0, "expected import/no-extraneous-dependencies");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${factory.name} allows devDependency import in test files`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-test-ok-"));
    try {
      writeMinimalProject(root);
      stubInstalledPackage(root, "vitest");
      writeFileSync(
        join(root, "src", "ok.test.ts"),
        'import { describe, it, expect } from "vitest";\ndescribe("x", () => { it("y", () => { expect(1).toBe(1); }); });\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/ok.test.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${factory.name} reports devDependency import in production app source`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-app-devdep-"));
    try {
      writeMinimalProject(root);
      stubInstalledPackage(root, "vitest");
      writeFileSync(
        join(root, "src", "app.ts"),
        'import { describe } from "vitest";\nexport const unused = describe;\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/app.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.ok(hits.length > 0, "expected vitest import in app.ts to be reported");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${factory.name} allows devDependency import in vite.config.ts`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-vite-config-"));
    try {
      writeMinimalProject(root);
      stubVitestPackage(root);
      writeFileSync(
        join(root, "vite.config.ts"),
        'import { defineConfig } from "vitest/config";\nexport default defineConfig({});\n',
      );
      writeFileSync(
        join(root, "src", "app.ts"),
        'import { defineConfig } from "vitest/config";\nexport const cfg = defineConfig;\n',
      );
      const configResults = await lintProject(
        root,
        factory.config(root),
        ["vite.config.ts"],
      );
      const configHits = messagesForRule(
        configResults,
        "import/no-extraneous-dependencies",
      );
      assert.equal(
        configHits.length,
        0,
        configHits.map((h) => h.message).join("\n"),
      );
      const appResults = await lintProject(root, factory.config(root), [
        "src/app.ts",
      ]);
      const appHits = messagesForRule(
        appResults,
        "import/no-extraneous-dependencies",
      );
      assert.ok(
        appHits.length > 0,
        "expected vitest/config import in src/app.ts to be reported",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test(`${factory.name} ignores relative and node: imports`, async () => {
    const root = mkdtempSync(join(tmpdir(), "extraneous-relative-"));
    try {
      writeMinimalProject(root);
      writeFileSync(join(root, "src", "util.ts"), "export const util = 1;\n");
      writeFileSync(
        join(root, "src", "ok.ts"),
        'import { util } from "./util.js";\nimport path from "node:path";\nexport const merged = util + path.sep.length;\n',
      );
      const results = await lintProject(
        root,
        factory.config(root),
        ["src/ok.ts"],
      );
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}

test("allows vitest.setup.ts and workflow *.test.ts globs", async () => {
  const root = mkdtempSync(join(tmpdir(), "extraneous-globs-"));
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify(
        {
          name: "extraneous-fixture",
          type: "module",
          devDependencies: {
            vitest: "3.0.0",
            "@testing-library/jest-dom": "6.0.0",
          },
        },
        null,
        2,
      ),
    );
    writeFileSync(
      join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          jsx: "preserve",
          module: "ESNext",
          moduleResolution: "bundler",
          noEmit: true,
        },
        include: ["**/*.ts", "**/*.tsx", ".github/**/*.ts"],
      }),
    );
    mkdirSync(join(root, "src"), { recursive: true });
    stubVitestPackage(root);
    stubInstalledPackage(root, "@testing-library/jest-dom");
    mkdirSync(join(root, "test"), { recursive: true });
    mkdirSync(join(root, ".github", "workflows"), { recursive: true });
    mkdirSync(join(root, "src", "test"), { recursive: true });
    writeFileSync(
      join(root, "test", "vitest.setup.ts"),
      'import { afterEach } from "vitest";\nafterEach(() => {});\n',
    );
    writeFileSync(
      join(root, ".github", "workflows", "ci.yml.test.ts"),
      'import { describe, it } from "vitest";\ndescribe("ci", () => { it("x", () => {}); });\n',
    );
    writeFileSync(
      join(root, "src", "test", "setup.ts"),
      'import "@testing-library/jest-dom";\nimport { afterEach } from "vitest";\nafterEach(() => {});\n',
    );
    const config = createReactAppConfig({ tsconfigRootDir: root });
    const setup = await lintProject(root, config, ["test/vitest.setup.ts"]);
    const workflow = await lintProject(root, config, [
      ".github/workflows/ci.yml.test.ts",
    ]);
    const srcTest = await lintProject(root, config, ["src/test/setup.ts"]);
    assert.equal(
      fatalMessages(workflow).length,
      0,
      `workflow file must parse: ${fatalMessages(workflow).map((m) => m.message).join("\n")}`,
    );
    for (const results of [setup, workflow, srcTest]) {
      const hits = messagesForRule(
        results,
        "import/no-extraneous-dependencies",
      );
      assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("allows devDependency import in scripts/", async () => {
  const root = mkdtempSync(join(tmpdir(), "extraneous-scripts-"));
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify(
        {
          name: "extraneous-fixture",
          type: "module",
          devDependencies: { "@vercel/blob": "1.0.0" },
        },
        null,
        2,
      ),
    );
    writeFileSync(
      join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          module: "ESNext",
          moduleResolution: "bundler",
          noEmit: true,
        },
        include: ["**/*.ts"],
      }),
    );
    stubInstalledPackage(root, "@vercel/blob");
    mkdirSync(join(root, "scripts"), { recursive: true });
    writeFileSync(
      join(root, "scripts", "tool.ts"),
      'import { list } from "@vercel/blob";\nexport const x = list;\n',
    );
    const results = await lintProject(
      root,
      createReactAppConfig({ tsconfigRootDir: root }),
      ["scripts/tool.ts"],
    );
    const hits = messagesForRule(results, "import/no-extraneous-dependencies");
    assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("allows *TestExtras.ts test helper imports", async () => {
  const root = mkdtempSync(join(tmpdir(), "extraneous-testextras-"));
  try {
    writeMinimalProject(root);
    stubInstalledPackage(root, "vitest");
    mkdirSync(join(root, "src", "api"), { recursive: true });
    writeFileSync(
      join(root, "src", "api", "plixClientTestExtras.ts"),
      'import { describe } from "vitest";\nexport const x = describe;\n',
    );
    const results = await lintProject(
      root,
      createReactAppConfig({ tsconfigRootDir: root }),
      ["src/api/plixClientTestExtras.ts"],
    );
    const hits = messagesForRule(results, "import/no-extraneous-dependencies");
    assert.equal(hits.length, 0, hits.map((h) => h.message).join("\n"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});