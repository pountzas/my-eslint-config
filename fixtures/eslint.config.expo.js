import { createExpoAppConfig } from "../src/expo-app.js";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const fixturesDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(fixturesDir);

export default createExpoAppConfig({ tsconfigRootDir: repoRoot });
