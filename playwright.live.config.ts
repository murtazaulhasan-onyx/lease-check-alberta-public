import { defineConfig, devices } from "@playwright/test";

/**
 * LIVE AI smoke test: one real Sonnet 5.5 review of sample L02 through the browser UI.
 * Never part of `npm run test:e2e`. Run from a shell that holds ANTHROPIC_API_KEY, after
 * `npm run build`:
 *
 *   PowerShell:  $env:LIVE_SMOKE_APPROVED_USD = "0.094"; npm run test:live
 *
 * Expected cost about US$0.05 (measured L02 prompt 15,510 tokens in, 2,077 out); worst case
 * US$0.094 (estimated prompt 19,000 tokens + max_tokens 5,600, one attempt, no retries, no caching).
 *
 * Zero-cost rehearsal of the same assertions in fixture mode (checks the test, not the model):
 *   $env:LIVE_SMOKE_REHEARSAL = "1"; npm run test:live
 */
const WORST_CASE_USD = 0.094;
const rehearsal = process.env.LIVE_SMOKE_REHEARSAL === "1";
// Or test an app the owner started in their own shell with `npm run start:local:ai` (the paid call
// is made by that process, which holds the key):
//   LIVE_SMOKE_BASE_URL=http://localhost:3000 LIVE_SMOKE_APPROVED_USD=0.094 npm run test:live
const external = process.env.LIVE_SMOKE_BASE_URL;
if (!rehearsal) {
  if (!external && !process.env.ANTHROPIC_API_KEY)
    throw new Error("ANTHROPIC_API_KEY is not set in this shell. Run this from the shell that holds it, or start `npm run start:local:ai` there and set LIVE_SMOKE_BASE_URL.");
  const approved = Number(process.env.LIVE_SMOKE_APPROVED_USD ?? "0");
  if (!(approved >= WORST_CASE_USD))
    throw new Error(`This test makes ONE paid Sonnet 5.5 call: expected ~US$0.05, worst case US$${WORST_CASE_USD}. Set LIVE_SMOKE_APPROVED_USD to at least ${WORST_CASE_USD} to approve it.`);
}

export default defineConfig({
  testDir: "tests/live",
  timeout: 180_000,
  expect: { timeout: 120_000 },
  workers: 1,
  retries: 0, // never repeat a paid call automatically
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], baseURL: external ?? "http://127.0.0.1:3200", trace: "off", screenshot: "off" },
  webServer: external ? undefined : {
    command: "npx next start -p 3200 -H 127.0.0.1",
    url: "http://127.0.0.1:3200",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      LEASE_CHECK_DEPLOYMENT: "local",
      LEASE_CHECK_PROVIDER: rehearsal ? "fixture" : "anthropic",
      ANTHROPIC_MODEL: "claude-sonnet-5-5",
      ANTHROPIC_MAX_TOKENS: "5600",
      ANTHROPIC_SDK_MAX_RETRIES: "0",
      LEASE_CHECK_MAX_ATTEMPTS: "1",
      LEASE_CHECK_MAX_INPUT_TOKENS: "24000",
      ANTHROPIC_FALLBACKS: "off",
      LEASE_CHECK_RATE_LIMIT_PER_MIN: "2",
      LIVE_SMOKE_REHEARSAL: rehearsal ? "1" : "",
    },
  },
});
