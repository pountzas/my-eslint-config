import { createNextAppConfig } from "../src/next-app.js";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const fixturesDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(fixturesDir);

export default createNextAppConfig({
  tsconfigRootDir: repoRoot,
  nextRootDir: join(repoRoot, "fixtures"),
});
