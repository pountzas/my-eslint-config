import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const ESLINT_10 = "eslint@10";

function run(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: "utf8", timeout: 240_000 });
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

test("Expo preset fails with a clear message on ESLint 10; React and Next presets still lint", { timeout: 300_000 }, () => {
  const dir = installConsumerWithEslint10();
  try {
    const eslintVersion = JSON.parse(
      readFileSync(join(dir, "node_modules", "eslint", "package.json"), "utf8"),
    ).version;
    assert.match(eslintVersion, /^10\./, "consumer must run ESLint 10");

    const expo = lintWith(dir, "createExpoAppConfig", "");
    const expoOutput = `${expo.stdout}\n${expo.stderr}`;
    assert.notEqual(expo.status, 0, "Expo preset must not silently pass on ESLint 10");
    assert.match(expoOutput, /createExpoAppConfig .*ESLint 10/);
    assert.match(expoOutput, /ESLint 9/);
    assert.doesNotMatch(expoOutput, /getFilename is not a function/);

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
