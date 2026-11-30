import { defineConfig, devices } from "@playwright/test";

/**
 * E2E through the normal UI against a production build (`npm run build` first).
 * Two servers: local mode (all inputs) on 3100 and public demo mode on 3101.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { trace: "retain-on-failure", permissions: ["clipboard-read", "clipboard-write"] },
  projects: [
    { name: "local", testIgnore: /public\.spec|mobile\.spec|live-failure\.spec|paid-approval\.spec/, use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3100" } },
    { name: "live-failure", testMatch: /live-failure\.spec|paid-approval\.spec/, use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3102" } },
    { name: "public", testMatch: /public\.spec/, use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3101" } },
    { name: "mobile", testMatch: /mobile\.spec/, use: { ...devices["Pixel 7"], baseURL: "http://127.0.0.1:3100" } },
  ],
  webServer: [
    { command: "npx next start -p 3100 -H 127.0.0.1", url: "http://127.0.0.1:3100", reuseExistingServer: false, timeout: 120_000, env: { LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "fixture", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120" } },
    { command: "npx next start -p 3101 -H 127.0.0.1", url: "http://127.0.0.1:3101", reuseExistingServer: false, timeout: 120_000, env: { LEASE_CHECK_DEPLOYMENT: "public", LEASE_CHECK_PROVIDER: "fixture", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120" } },
    // AI provider selected but deliberately unconfigured, with the course demo's caps: exercises cost approval and
    // the live-failure path with no network call.
    { command: "npx next start -p 3102 -H 127.0.0.1", url: "http://127.0.0.1:3102", reuseExistingServer: false, timeout: 120_000, env: { LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120", ANTHROPIC_MAX_TOKENS: "5600", LEASE_CHECK_MAX_INPUT_TOKENS: "24000", LEASE_CHECK_MAX_ATTEMPTS: "1" } },
  ],
});
