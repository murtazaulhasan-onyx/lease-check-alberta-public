#!/usr/bin/env node
/**
 * Runs Vitest with a normalized working directory.
 *
 * On Windows, a lowercase drive letter in the cwd (e.g. `c:\dev\...`, which VS Code terminals can
 * produce) makes Vitest load two copies of its runner, and every suite fails with
 * "Cannot read properties of undefined (reading 'config')". Upper-casing the drive letter avoids it.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const cwd = process.cwd().replace(/^([a-z]):/, (_, d) => `${d.toUpperCase()}:`);
const bin = join(cwd, "node_modules", "vitest", "vitest.mjs");
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
