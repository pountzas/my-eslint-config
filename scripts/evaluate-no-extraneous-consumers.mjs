/**
 * Consumer evaluation for import/no-extraneous-dependencies (issue #34).
 * Copies live checkouts to E: scratch (no node_modules), npm ci, installs packed
 * @pountzas/eslint-config from REPO_ROOT, then counts rule reports per workspace.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scratchRoot = "E:/eslint-config-scratch/issue-34";
const npmCli =
  process.env.npm_execpath ??
  join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");

/** @param {string[]} args @param {string} cwd @param {number} [timeout] */
function npm(args, cwd, timeout = 600_000) {
  const result = spawnSync(process.execPath, [npmCli, ...args], {
    cwd,
    encoding: "utf8",
    timeout,
    shell: false,
    maxBuffer: 50 * 1024 * 1024,
  });
  return result;
}

/** @param {string} cmd @param {string[]} args @param {string} cwd */
function run(cmd, args, cwd) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    timeout: 600_000,
    shell: false,
    maxBuffer: 50 * 1024 * 1024,
  });
}

/** @param {string} source @param {string} dest */
function robocopyMirror(source, dest) {
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true });
  }
  const result = run(
    "robocopy",
    [source, dest, "/E", "/XD", "node_modules", ".git", "dist", "coverage", ".next", ".expo", "target", "src-tauri/target"],
    process.cwd(),
  );
  const code = result.status ?? 1;
  if (code >= 8) {
    throw new Error(`robocopy failed (${code}):\n${result.stderr}\n${result.stdout}`);
  }
}

/**
 * @typedef {{ label: string, source: string, workspaces: { rel: string, eslintArgs?: string[] }[] }} Consumer
 */
/** @type {Consumer[]} */
const CONSUMERS = [
  {
    label: "plix_tv",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/plix_tv",
    workspaces: [
      { rel: "apps/desktop" },
      { rel: "apps/mobile" },
    ],
  },
  {
    label: "reach-Panel",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/reach-Panel",
    workspaces: [{ rel: "." }, { rel: "companion" }],
  },
  {
    label: "TuRuToDo",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/TuRuToDo",
    workspaces: [{ rel: "." }],
  },
  {
    label: "PC-Temp",
    source: "E:/c backup 4 10 25/code/12. win-mac apps/PC-Temp",
    workspaces: [{ rel: "." }],
  },
  {
    label: "3d-print-eshop",
    source: "E:/c backup 4 10 25/code/3.React Native/3d-print-eshop",
    workspaces: [
      { rel: "." },
      { rel: "apps/web" },
      { rel: "apps/mobile" },
      { rel: "packages/garment3d" },
      { rel: "packages/garment3d-react" },
    ],
  },
];

function packConfig() {
  const pack = npm(["pack", "--silent", "--pack-destination", scratchRoot], repoRoot);
  if (pack.status !== 0) {
    throw new Error(pack.stderr || pack.stdout);
  }
  const line = pack.stdout.trim().split(/\r?\n/).pop();
  return join(scratchRoot, line);
}

/** @param {string} workspaceCwd */
function countExtraneousReports(workspaceCwd) {
  const eslintBin = join(workspaceCwd, "node_modules", ".bin", "eslint");
  const eslintJs = join(workspaceCwd, "node_modules", "eslint", "bin", "eslint.js");
  const eslintEntry = existsSync(eslintBin)
    ? eslintBin
    : existsSync(eslintJs)
      ? eslintJs
      : null;
  if (!eslintEntry) {
    return { skipped: true, reason: "no eslint in workspace node_modules", count: 0 };
  }
  const configNames = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs"];
  if (!configNames.some((name) => existsSync(join(workspaceCwd, name)))) {
    return { skipped: true, reason: "no eslint.config in workspace", count: 0 };
  }
  const args =
    eslintEntry.endsWith(".js")
      ? [eslintEntry, ".", "--format", "json", "--no-error-on-unmatched-pattern"]
      : [".", "--format", "json", "--no-error-on-unmatched-pattern"];
  const exec =
    eslintEntry.endsWith(".js")
      ? spawnSync(process.execPath, args, {
          cwd: workspaceCwd,
          encoding: "utf8",
          timeout: 900_000,
          maxBuffer: 80 * 1024 * 1024,
        })
      : run(eslintEntry, args.slice(1), workspaceCwd);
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
    fatal = (exec.stderr || exec.stdout || "").slice(0, 500);
  }
  if (fatal) {
    return { skipped: true, reason: `eslint failed: ${fatal}`, count: 0 };
  }
  return { skipped: false, count };
}

mkdirSync(scratchRoot, { recursive: true });
const tarball = packConfig();
console.log(`packed: ${tarball}`);

/** @type {Record<string, { count: number, skipped?: boolean, reason?: string }>} */
const report = {};

for (const consumer of CONSUMERS) {
  const dest = join(scratchRoot, consumer.label);
  console.log(`copying ${consumer.label}...`);
  robocopyMirror(consumer.source.replace(/\//g, "\\"), dest);
  console.log(`npm ci ${consumer.label}...`);
  const ci = npm(["ci", "--no-audit", "--no-fund"], dest, 900_000);
  if (ci.status !== 0) {
    throw new Error(`npm ci failed for ${consumer.label}:\n${ci.stderr}`);
  }
  const install = npm(["install", "--no-audit", "--no-fund", tarball], dest, 900_000);
  if (install.status !== 0) {
    throw new Error(
      `install packed config failed for ${consumer.label}:\n${install.stderr}`,
    );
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