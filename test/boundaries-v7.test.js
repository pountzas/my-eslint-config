import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { ESLint } from "eslint";
import boundariesPlugin from "eslint-plugin-boundaries";

import { createBoundariesConfig } from "../src/boundaries.js";

const FILES = {
  "src/features/a/index.js": "export const a = 1;\n",
  "src/features/a/internal.js": "export const i = 1;\n",
  "src/features/a/uses-shared.js":
    'import { s } from "../../shared/s.js";\nexport const u = s;\n',
  "src/features/b/index.js":
    'import { a } from "../a/index.js";\nimport { i } from "../a/internal.js";\nimport { s } from "../../shared/s.js";\nimport { c } from "../../core/c.js";\nexport const b = [a, i, s, c];\n',
  "src/features/b/own.js":
    'import { b } from "./index.js";\nexport const o = b;\n',
  "src/features/c/index.js":
    'import { x } from "../../infra/deep/x.js";\nimport { k } from "../../cache/Ctx.js";\nimport { z } from "../../cache/other.js";\nexport const c = [x, k, z];\n',
  "src/shared/s.js": "export const s = 1;\n",
  "src/shared/bad.js":
    'import { b } from "../features/b/index.js";\nimport { i } from "../features/a/internal.js";\nimport path from "node:path";\nexport const y = [b, i, path];\n',
  "src/core/c.js": 'import { s } from "../shared/s.js";\nexport const c = s;\n',
  "src/cache/Ctx.js": "export const k = 1;\n",
  "src/cache/other.js": "export const z = 1;\n",
  "src/infra/deep/x.js": "export const x = 1;\n",
  "src/unknown/u.js": 'import { s } from "../shared/s.js";\nexport const u = s;\n',
};

const elements = [
  { type: "feature", pattern: "src/features/*", capture: ["name"] },
  { type: "shared", pattern: "src/shared" },
  { type: "core", pattern: "src/core" },
  { type: "cache", pattern: "src/cache" },
  { type: "infra", pattern: "src/infra" },
];

const policies = [
  {
    from: "feature",
    allow: [
      "feature",
      "shared",
      { element: { type: "cache", fileInternalPath: "Ctx.js" } },
    ],
  },
  { from: ["feature", "core"], allow: "core" },
  { from: ["shared", "core"], allow: ["shared"] },
  { from: "feature", disallow: "infra", message: "no infra from features" },
  { from: { type: "feature" }, allow: { type: "infra" } },
];

const entryPoints = [
  { target: "feature", allow: "index.js" },
  { target: ["shared", "core", "cache", "infra"], allow: "**" },
];

function writeProject(files = FILES) {
  const dir = mkdtempSync(join(tmpdir(), "boundaries-v7-"));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

async function lint(dir, blocks) {
  const eslint = new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      { files: ["**/*.js"], languageOptions: { sourceType: "module" } },
      ...blocks,
    ],
  });
  const results = await eslint.lintFiles(["src"]);
  return results
    .flatMap((r) =>
      r.messages.map((m) => ({
        file: r.filePath.slice(dir.length + 1).replaceAll("\\", "/"),
        line: m.line,
        ruleId: m.ruleId,
        fatal: m.fatal === true,
      })),
    )
    .sort((p, q) =>
      `${p.file}:${p.line}:${p.ruleId}`.localeCompare(
        `${q.file}:${q.line}:${q.ruleId}`,
      ),
    );
}

async function withCapturedOutput(run) {
  const lines = [];
  const original = { warn: console.warn, log: console.log, error: console.error };
  for (const name of Object.keys(original)) {
    console[name] = (...args) => lines.push(args.join(" "));
  }
  try {
    return { value: await run(), lines };
  } finally {
    Object.assign(console, original);
  }
}

test("createBoundariesConfig lints with no boundaries deprecation warnings", async () => {
  const dir = writeProject();
  try {
    const block = createBoundariesConfig({
      files: ["src/**/*.js"],
      elements,
      policies,
      entryPoints,
    });
    const { value, lines } = await withCapturedOutput(() => lint(dir, [block]));
    assert.deepEqual(
      lines.filter((line) => line.includes("[boundaries]")),
      [],
    );
    assert.ok(value.length > 0, "fixture project is expected to have violations");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("boundaries resolve TypeScript aliases and extensionless imports", async () => {
  const dir = writeProject({
    "tsconfig.json": JSON.stringify({
      compilerOptions: { paths: { "@/*": ["./src/*"] } },
    }),
    "src/app/page.ts": "export const page = 1;\n",
    "src/shared/id.ts": "export const id = 2;\n",
    "src/lib/use.ts": [
      'import "@/app/page";',
      'import "../app/page";',
      'import "@/shared/id";',
    ].join("\n"),
  });
  try {
    const block = createBoundariesConfig({
      tsconfigRootDir: dir,
      files: "src/**/*.ts",
      elements: [
        { type: "app", pattern: "src/app" },
        { type: "shared", pattern: "src/shared" },
        { type: "lib", pattern: "src/lib" },
      ],
      policies: [{ from: "lib", allow: "shared" }],
      entryPoints: [{ target: ["app", "shared"], allow: "**" }],
    });
    const eslint = new ESLint({
      cwd: dir,
      overrideConfigFile: true,
      overrideConfig: [block],
    });
    const [{ messages }] = await eslint.lintFiles(["src/lib/use.ts"]);
    for (const { message } of messages) {
      assert.doesNotMatch(message, /Resolve error/);
    }
    assert.deepEqual(
      messages.map(({ line, ruleId }) => [line, ruleId]),
      [
        [1, "boundaries/element-types"],
        [2, "boundaries/element-types"],
      ],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("createBoundariesConfig reports the same violations as the legacy v6 rules", async () => {
  const dir = writeProject();
  try {
    const legacy = {
      files: ["src/**/*.js"],
      plugins: { boundaries: boundariesPlugin },
      settings: { "boundaries/elements": elements },
      rules: {
        "boundaries/element-types": ["error", { default: "disallow", policies }],
        "boundaries/entry-point": [
          "error",
          { default: "disallow", policies: entryPoints },
        ],
      },
    };
    const { value: expected } = await withCapturedOutput(() =>
      lint(dir, [legacy]),
    );
    const actual = await lint(dir, [
      createBoundariesConfig({
        files: ["src/**/*.js"],
        elements,
        policies,
        entryPoints,
      }),
    ]);
    assert.ok(expected.some((m) => m.ruleId === "boundaries/entry-point"));
    assert.ok(expected.some((m) => m.ruleId === "boundaries/element-types"));
    assert.ok(expected.every((m) => !m.fatal));
    assert.deepEqual(actual, expected);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
