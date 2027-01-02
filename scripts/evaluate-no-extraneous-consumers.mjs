/**
 * Consumer evaluation for import/no-extraneous-dependencies (issue #34).
 * Copies live checkouts to E: scratch (no node_modules), installs deps, packs
 * this branch's @pountzas/eslint-config, then counts rule reports per workspace.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scratchRoot = "E:/eslint-config-scratch/issue-34";
const npmCli =
  process.env.npm_execpath ??
  join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");

/** @param {string[]} args @param {string} cwd @param {number} [timeout] */
function npm(args, cwd, timeout = 900_000) {
  return spawnSync(process.execPath, [npmCli, ...args], {
    cwd,
    encoding: "utf8",
    timeout,
    shell: false,
    maxBuffer: 80 * 1024 * 1024,
  });
}

/** @param {string[]} args @param {string} cwd */
function pnpm(args, cwd) {
  return spawnSync("pnpm", args, {
    cwd,
    encoding: "utf8",
    timeout: 900_000,
    shell: true,
    maxBuffer: 80 * 1024 * 1024,
  });
}

/** @param {string} cmd @param {string[]} args @param {string} cwd */
function run(cmd, args, cwd) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    timeout: 900_000,
    shell: false,
    maxBuffer: 80 * 1024 * 1024,
  });
}

/** @param {string} source @param {string} dest */
function robocopyMirror(source, dest) {
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true });
  }
  const result = run(
    "robocopy",
    [
      source,
      dest,
      "/E",
      "/XD",
      "node_modules",
      ".git",
      "dist",
      "coverage",
      ".next",
      ".expo",
      "target",
      "src-tauri/target",
    ],
    process.cwd(),
  );
  const code = result.status ?? 1;
  if (code >= 8) {
    throw new Error(`robocopy failed (${code}):\n${result.stderr}\n${result.stdout}`);
  }
}

/**
 * @typedef {{ label: string, source: string, prepare: (scratch: string, tarball: string) => void, workspaces: { rel: string }[] }} Consumer
 */

/** @param {string} scratch @param {string} rel */
function removeNodeModules(scratch, rel) {
  const nm = join(scratch, rel, "node_modules");
  if (existsSync(nm)) {
    rmSync(nm, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  }
}

/** @param {string} scratch @param {string} rel */
function npmCiOnly(scratch, rel) {
  const cwd = join(scratch, rel);
  removeNodeModules(scratch, rel);
  const ci = npm(["ci", "--no-audit", "--no-fund", "--legacy-peer-deps"], cwd);
  if (ci.status !== 0) {
    throw new Error(`npm ci failed for ${rel}:\n${ci.stderr}`);
  }
}

/** @param {string} scratch @param {string} rel @param {string} tarball */
function npmCiAndPackInstall(scratch, rel, tarball) {
  const cwd = join(scratch, rel);
  removeNodeModules(scratch, rel);
  const ci = npm(["ci", "--no-audit", "--no-fund", "--legacy-peer-deps"], cwd);
  if (ci.status !== 0) {
    throw new Error(`npm ci failed for ${rel}:\n${ci.stderr}`);
  }
  const install = npm(
    ["install", "--no-audit", "--no-fund", "--legacy-peer-deps", tarball],
    cwd,
  );
  if (install.status !== 0) {
    throw new Error(`install packed config failed for ${rel}:\n${install.stderr}`);
  }
}

/** @type {Consumer[]} */
const CONSUMERS = [
  {
    label: "plix_tv",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/plix_tv",
    prepare(scratch, tarball) {
      for (const rel of ["packages/plix-api", "packages/watch-providers"]) {
        npmCiOnly(scratch, rel);
      }
      for (const rel of ["apps/desktop", "apps/mobile"]) {
        npmCiAndPackInstall(scratch, rel, tarball);
      }
    },
    workspaces: [{ rel: "apps/desktop" }, { rel: "apps/mobile" }],
  },
  {
    label: "reach-Panel",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/reach-Panel",
    prepare(scratch, tarball) {
      npmCiAndPackInstall(scratch, ".", tarball);
      npmCiAndPackInstall(scratch, "companion", tarball);
    },
    workspaces: [{ rel: "." }, { rel: "companion" }],
  },
  {
    label: "TuRuToDo",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/TuRuToDo",
    prepare(scratch, tarball) {
      npmCiAndPackInstall(scratch, ".", tarball);
    },
    workspaces: [{ rel: "." }],
  },
  {
    label: "PC-Temp",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/PC-Temp",
    prepare(scratch, tarball) {
      npmCiAndPackInstall(scratch, ".", tarball);
    },
    workspaces: [{ rel: "." }],
  },
  {
    label: "3d-print-eshop",
    source: "E:/c backup 4 10 25/code/3.React Native/3d-print-eshop",
    prepare(scratch, tarball) {
      const install = pnpm(["install", "--frozen-lockfile"], scratch);
      if (install.status !== 0) {
        throw new Error(`pnpm install failed:\n${install.stderr}`);
      }
      const tooling = join(scratch, "tooling/eslint");
      const patched = npm(["install", "--no-audit", "--no-fund", tarball], tooling);
      if (patched.status !== 0) {
        throw new Error(`patch @pountzas in tooling/eslint failed:\n${patched.stderr}`);
      }
      const relink = pnpm(["install"], scratch);
      if (relink.status !== 0) {
        throw new Error(`pnpm relink failed:\n${relink.stderr}`);
      }
    },
    workspaces: [
      { rel: "." },
      { rel: "apps/web" },
      { rel: "apps/mobile" },
      { rel: "packages/garment3d-react" },
    ],
  },
];

function packConfig() {
  mkdirSync(scratchRoot, { recursive: true });
  const pack = npm(["pack", "--silent", "--pack-destination", scratchRoot], repoRoot);
  if (pack.status !== 0) {
    throw new Error(pack.stderr || pack.stdout);
  }
  const line = pack.stdout.trim().split(/\r?\n/).pop();
  return join(scratchRoot, line);
}

/** @param {string} start */
function findEslintJs(start) {
  let dir = start;
  while (true) {
    const candidate = join(dir, "node_modules", "eslint", "bin", "eslint.js");
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

/** @param {string} workspaceCwd */
function countExtraneousReports(workspaceCwd) {
  const configNames = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs"];
  if (!configNames.some((name) => existsSync(join(workspaceCwd, name)))) {
    return { skipped: true, reason: "no eslint.config in workspace", count: 0 };
  }
  const eslintJs = findEslintJs(workspaceCwd);
  if (!eslintJs) {
    return { skipped: true, reason: "eslint not installed", count: 0 };
  }
  const exec = spawnSync(
    process.execPath,
    [eslintJs, ".", "--format", "json", "--no-error-on-unmatched-pattern"],
    {
      cwd: workspaceCwd,
      encoding: "utf8",
      timeout: 900_000,
      maxBuffer: 80 * 1024 * 1024,
    },
  );
  let count = 0;
  let fatal = "";
  try {
    const parsed = JSON.parse(exec.stdout || "[]");
    for (const file of parsed) {
      for (const message of file.messages ?? []) {
        if (message.ruleId === "import/no-extraneous-dependencies") {
          count += 1;
        }
      }
    }
  } catch {
    fatal = (exec.stderr || exec.stdout || "").slice(0, 800);
  }
  if (fatal) {
    return { skipped: true, reason: `eslint failed: ${fatal}`, count: 0 };
  }
  return { skipped: false, count };
}

const tarball = packConfig();
console.log(`packed: ${tarball}`);

/** @type {Record<string, { count: number, skipped?: boolean, reason?: string }>} */
const report = {};

for (const consumer of CONSUMERS) {
  const dest = join(scratchRoot, consumer.label);
  try {
    console.log(`copying ${consumer.label}...`);
    robocopyMirror(consumer.source.replace(/\//g, "\\"), dest);
    console.log(`install ${consumer.label}...`);
    consumer.prepare(dest, tarball);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    for (const workspace of consumer.workspaces) {
      const key = `${consumer.label}/${workspace.rel === "." ? "root" : workspace.rel}`;
      report[key] = { skipped: true, reason: `install failed: ${message}`, count: 0 };
      console.log(`${key}: skipped (install failed)`);
    }
    continue;
  }
  for (const workspace of consumer.workspaces) {
    const workspaceCwd = join(dest, workspace.rel);
    const key = `${consumer.label}/${workspace.rel === "." ? "root" : workspace.rel}`;
    const result = countExtraneousReports(workspaceCwd);
    report[key] = result;
    console.log(
      `${key}: ${result.skipped ? `skipped (${result.reason})` : `${result.count} report(s)`}`,
    );
  }
}

const outPath = join(scratchRoot, "evaluation.json");
writeFileSync(outPath, JSON.stringify({ tarball, report }, null, 2));
console.log(`wrote ${outPath}`);