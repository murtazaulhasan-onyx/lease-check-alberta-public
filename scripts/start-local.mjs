// Starts the production build in LOCAL mode (all input methods) on http://localhost:3000.
// Cross-platform alternative to `LEASE_CHECK_DEPLOYMENT=local next start`.
//
//   npm run start:local      fixture mode (no AI, no cost)
//   npm run start:local:ai   AI-assisted with claude-sonnet-5-5. Reads ANTHROPIC_API_KEY from THIS
//                            shell's environment (it is never printed, written or sent anywhere
//                            except to the Anthropic API). Each review costs money.
//
// Uses this project's own Next.js (never a cached npx copy) and explains what to do if
// dependencies or the build are missing.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const root = process.cwd();
const fail = (msg) => {
  console.error(`\n  Lease Check local demo can't start: ${msg}\n`);
  process.exit(1);
};

let nextBin;
try {
  const req = createRequire(join(root, "package.json"));
  nextBin = req.resolve("next/dist/bin/next");
  req.resolve("react");
} catch {
  fail("dependencies are missing or incomplete. Run `npm ci` (close any running dev/preview servers first), then `npm run build`.");
}
if (!existsSync(join(root, ".next", "BUILD_ID"))) fail("no production build found. Run `npm run build` first.");

const ai = process.argv.includes("--ai");
const env = { ...process.env, LEASE_CHECK_DEPLOYMENT: "local" };
if (ai) {
  if (!process.env.ANTHROPIC_API_KEY)
    fail("ANTHROPIC_API_KEY is not set in this shell. In PowerShell: $env:ANTHROPIC_API_KEY = Read-Host -MaskInput 'Anthropic key'  (then run this again).");
  // Same caps as the hosted demo: pinned model, bounded output, one attempt, no retries, no fallback.
  Object.assign(env, {
    LEASE_CHECK_PROVIDER: "anthropic",
    ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    ANTHROPIC_MAX_TOKENS: process.env.ANTHROPIC_MAX_TOKENS || "5600",
    ANTHROPIC_SDK_MAX_RETRIES: process.env.ANTHROPIC_SDK_MAX_RETRIES || "0",
    ANTHROPIC_FALLBACKS: process.env.ANTHROPIC_FALLBACKS || "off",
    LEASE_CHECK_MAX_ATTEMPTS: process.env.LEASE_CHECK_MAX_ATTEMPTS || "1",
    LEASE_CHECK_MAX_INPUT_TOKENS: process.env.LEASE_CHECK_MAX_INPUT_TOKENS || "24000",
  });
} else env.LEASE_CHECK_PROVIDER = process.env.LEASE_CHECK_PROVIDER || "fixture";

const port = process.env.PORT ?? "3000";
console.log(`\n  Lease Check (local mode, all input methods) -> http://localhost:${port}`);
console.log(
  ai
    ? `  AI-assisted: ${env.ANTHROPIC_MODEL} · key present (not shown) · max_tokens ${env.ANTHROPIC_MAX_TOKENS} · 1 attempt, no retries, no fallback model · about US$0.03-0.07 per review, at most ~US$0.10\n`
    : `  ${env.LEASE_CHECK_PROVIDER === "fixture" ? "Fixture mode: no AI, no cost" : `Provider: ${env.LEASE_CHECK_PROVIDER}`}\n`,
);
const child = spawn(process.execPath, [nextBin, "start", "-p", port], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));
