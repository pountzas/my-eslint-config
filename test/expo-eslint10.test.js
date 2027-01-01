import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const npmCli =
  process.env.npm_execpath ??
  (process.platform === "win32"
    ? join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js")
    : join(dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"));
const ESLINT_10 = "eslint@10";

/** @param {string} command @param {string[]} args @param {string} cwd */
function run(command, args, cwd) {
  const options = { cwd, encoding: "utf8", timeout: 240_000, shell: false };
  if (command === "npm") {
    return spawnSync(process.execPath, [npmCli, ...args], options);
  }
  const normalized = command.replace(/\\/g, "/");
  if (normalized.endsWith("/.bin/eslint")) {
    const eslintJs = join(dirname(command), "..", "eslint", "bin", "eslint.js");
    return spawnSync(process.execPath, [eslintJs, ...args], options);
  }
  return spawnSync(command, args, options);
}

/** Packs this repo and installs the tarball next to ESLint 10 in a temp consumer. */
function installConsumerWithEslint10() {
  const dir = mkdtempSync(join(tmpdir(), "eslint-config-eslint10-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  const packed = run("npm", ["pack", "--silent", "--pack-destination", dir], repoRoot);
  assert.equal(packed.status, 0, packed.stderr);
  const tarball = join(dir, packed.stdout.trim().split("\n").pop());
  const install = run(
    "npm",
    ["install", "--silent", "--no-audit", "--no-fund", tarball, ESLINT_10, "typescript@5", "@types/react@19"],
    dir,
  );
  assert.equal(install.status, 0, install.stderr);
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, jsx: "preserve", module: "ESNext", moduleResolution: "bundler", noEmit: true },
      include: ["*.tsx"],
    }),
  );
  writeFileSync(join(dir, "App.tsx"), "export function App() {\n  return <div>hi</div>;\n}\n");
  return dir;
}

function lintWith(dir, factory, args) {
  writeFileSync(
    join(dir, "eslint.config.mjs"),
    `import { ${factory} } from "@pountzas/eslint-config";\nexport default ${factory}({ tsconfigRootDir: import.meta.dirname${args} });\n`,
  );
  return run(join(dir, "node_modules", ".bin", "eslint"), ["App.tsx"], dir);
}

test("Expo preset lints cleanly on ESLint 10; React and Next presets still lint", { timeout: 300_000 }, () => {
  const dir = installConsumerWithEslint10();
  try {
    const eslintVersion = JSON.parse(
      readFileSync(join(dir, "node_modules", "eslint", "package.json"), "utf8"),
    ).version;
    assert.match(eslintVersion, /^10\./, "consumer must run ESLint 10");

    const expo = lintWith(dir, "createExpoAppConfig", "");
    const expoOutput = `${expo.stdout}\n${expo.stderr}`;
    assert.doesNotMatch(expoOutput, /getFilename is not a function/);
    assert.equal(expo.status, 0, `Expo preset on ESLint 10:\n${expoOutput}`);

    const react = lintWith(dir, "createReactAppConfig", "");
    assert.equal(react.status, 0, `React preset on ESLint 10:\n${react.stdout}${react.stderr}`);

    mkdirSync(join(dir, "pages"), { recursive: true });
    writeFileSync(join(dir, "pages", "index.tsx"), "export default function P() {\n  return null;\n}\n");
    const next = lintWith(dir, "createNextAppConfig", ", nextRootDir: import.meta.dirname");
    assert.equal(next.status, 0, `Next preset on ESLint 10:\n${next.stdout}${next.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


/**
 * npm workspace: root has ESLint 10 and the hoisted preset, the `companion`
 * sub-package has its own ESLint 9. This is the setup the README recommends
 * for an Expo companion app inside a repo whose root uses ESLint 10. Both must lint the Expo preset.
 */
function installHoistedWorkspace() {
  const dir = mkdtempSync(join(tmpdir(), "eslint-config-workspace-"));
  const companion = join(dir, "companion");
  mkdirSync(companion);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  const packed = run("npm", ["pack", "--silent", "--pack-destination", dir], repoRoot);
  assert.equal(packed.status, 0, packed.stderr);
  const tarball = `./${packed.stdout.trim().split("\n").pop()}`;
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({
      name: "workspace-root",
      private: true,
      type: "module",
      workspaces: ["companion"],
      devDependencies: { eslint: "^10", "@pountzas/eslint-config": `file:${tarball}` },
    }),
  );
  writeFileSync(
    join(companion, "package.json"),
    JSON.stringify({
      name: "companion",
      private: true,
      type: "module",
      devDependencies: { eslint: "^9.22.0" },
    }),
  );
  const install = run(
    "npm",
    ["install", "--silent", "--no-audit", "--no-fund", "typescript@5", "@types/react@19"],
    dir,
  );
  assert.equal(install.status, 0, install.stderr);
  writeFileSync(
    join(companion, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, jsx: "preserve", module: "ESNext", moduleResolution: "bundler", noEmit: true },
      include: ["*.tsx"],
    }),
  );
  writeFileSync(join(companion, "App.tsx"), "export function App() {\n  return <div>hi</div>;\n}\n");
  writeFileSync(
    join(companion, "eslint.config.mjs"),
    'import { createExpoAppConfig } from "@pountzas/eslint-config";\nexport default createExpoAppConfig({ tsconfigRootDir: import.meta.dirname });\n',
  );
  return { dir, companion };
}

function installedVersion(packageJsonPath) {
  return JSON.parse(readFileSync(packageJsonPath, "utf8")).version;
}

test("Expo preset lints in a hoisted workspace: sub-package on ESLint 9 and root on ESLint 10", { timeout: 300_000 }, () => {
  const { dir, companion } = installHoistedWorkspace();
  try {
    assert.match(installedVersion(join(dir, "node_modules", "eslint", "package.json")), /^10\./);
    assert.match(installedVersion(join(companion, "node_modules", "eslint", "package.json")), /^9\./);
    assert.ok(
      existsSync(join(dir, "node_modules", "@pountzas", "eslint-config", "package.json")),
      "preset must be hoisted to the workspace root",
    );

    const companionLint = run(join(companion, "node_modules", ".bin", "eslint"), ["App.tsx"], companion);
    const companionOutput = `${companionLint.stdout}\n${companionLint.stderr}`;
    assert.equal(companionLint.status, 0, `companion on ESLint 9:\n${companionOutput}`);

    // The root still runs ESLint 10, so the plain ESLint 10 rejection must hold there.
    writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(companion, "tsconfig.json"), "utf8"));
    writeFileSync(join(dir, "App.tsx"), readFileSync(join(companion, "App.tsx"), "utf8"));
    writeFileSync(join(dir, "eslint.config.mjs"), readFileSync(join(companion, "eslint.config.mjs"), "utf8"));
    const rootLint = run(join(dir, "node_modules", ".bin", "eslint"), ["App.tsx"], dir);
    const rootOutput = `${rootLint.stdout}\n${rootLint.stderr}`;
    assert.doesNotMatch(rootOutput, /getFilename is not a function/);
    assert.equal(rootLint.status, 0, `root on ESLint 10:\n${rootOutput}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
