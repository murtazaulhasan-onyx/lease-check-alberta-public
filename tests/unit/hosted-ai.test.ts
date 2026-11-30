/**
 * Hosted AI controls: the public Worker can never call the model; the course demo needs verified
 * access for every review and a quota shared across instances; cost caps apply before any call.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { estimateInputTokens, createAnthropicProvider } from "../../src/lib/providers/anthropic";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import { ProviderError, type ProviderRequest, type ReviewProvider } from "../../src/lib/providers/types";
import { runReview } from "../../src/lib/pipeline";
import { serverConfig, serverProvider } from "../../src/lib/server/config";
import { handleReview } from "../../src/lib/server/handleReview";
import { reserveReview, type QuotaDb } from "../../src/lib/server/quota";
import { resetRateLimiter } from "../../src/lib/server/rateLimit";
import { pagesOf } from "./helpers";
import { approved } from "./approve";
const sampleObj = { kind: "sample", sampleId: "L02" };

const TEAM = "lease-check-test.cloudflareaccess.com";
const AUD = "b".repeat(64);
const demoEnv = {
  LEASE_CHECK_DEPLOYMENT: "public",
  LEASE_CHECK_PROVIDER: "anthropic",
  ANTHROPIC_MODEL: "claude-sonnet-5-5",
  LEASE_CHECK_REQUIRE_ACCESS: "true",
  LEASE_CHECK_ACCESS_TEAM_DOMAIN: TEAM,
  LEASE_CHECK_ACCESS_AUD: AUD,
  LEASE_CHECK_ALLOWED_EMAILS: "grader@example.com",
  LEASE_CHECK_GLOBAL_QUOTA_TOTAL: "3",
  LEASE_CHECK_GLOBAL_QUOTA_DAILY: "2",
  LEASE_CHECK_RATE_LIMIT_PER_MIN: "100",
};
const sample = JSON.stringify({ kind: "sample", sampleId: "L02" });
const code = (r: { body: unknown }) => (r.body as { error?: { code: string } }).error?.code;
const granted = async () => ({ ok: true as const, email: "grader@example.com" });
const denied = async () => ({ ok: false as const, reason: "missing" });

/** Real SQLite (the engine behind D1) wrapped in the D1 subset the quota module uses. */
function sqliteDb(): QuotaDb {
  const db = new DatabaseSync(":memory:");
  return {
    prepare(sql: string) {
      const st = db.prepare(sql);
      return {
        bind: (...v: unknown[]) => ({
          first: async <T,>() => ((sql.startsWith("CREATE") ? null : (st.get(...(v as never[])) ?? null)) as T | null),
          run: async () => (sql.startsWith("CREATE") ? db.exec(sql) : st.run(...(v as never[]))),
        }),
      };
    },
  };
}

/** A stand-in for the real model that records calls and never touches the network. */
function countingModel(): ReviewProvider & { calls: number } {
  const fixture = createFixtureProvider();
  const p = { id: "anthropic" as const, model: "claude-sonnet-5-5", fixture: false, calls: 0, analyze: async (...a: Parameters<ReviewProvider["analyze"]>) => (p.calls++, fixture.analyze(...a)) };
  return p;
}

beforeEach(() => resetRateLimiter());

/** Samples deliberately longer than the course demo cap: the UI offers a selection that fits. */
const LONG_BY_DESIGN = new Set(["L13"]);

describe("the public Worker can never call the model", () => {
  it("anthropic on Workers without access control is disabled with a visible reason", async () => {
    const cfg = serverConfig({ LEASE_CHECK_DEPLOYMENT: "public", LEASE_CHECK_PROVIDER: "anthropic", ANTHROPIC_MODEL: "claude-sonnet-5-5" }, true);
    expect(cfg.ai.allowed).toBe(false);
    const r = await runReview(pagesOf("L02"), { provider: serverProvider(cfg), timeoutMs: 500 });
    expect(r.status).toBe("failed");
    expect(r.failure?.message).toMatch(/not access-controlled/);
  });
  it("access control without a shared quota is also disabled", () => {
    const noQuota = Object.fromEntries(Object.entries(demoEnv).filter(([k]) => !k.startsWith("LEASE_CHECK_GLOBAL_QUOTA")));
    expect(serverConfig(noQuota, true).ai.allowed).toBe(false);
  });
  it("the course demo configuration enables it with hosted caps", () => {
    const cfg = serverConfig(demoEnv, true);
    expect(cfg.ai.allowed).toBe(true);
    expect(cfg.publicDemo).toBe(true); // samples only
    expect(cfg.ai.maxAttempts).toBe(1);
    expect(cfg.ai.sdkMaxRetries).toBe(0);
    expect(cfg.ai.fallbacks).toBe(false);
    expect(cfg.model).toBe("claude-sonnet-5-5");
  });
});

describe("course demo: access for every review", () => {
  const cfg = serverConfig(demoEnv, true);
  it("refuses samples without a verified token (direct workers.dev or bypassed Access)", async () => {
    const model = countingModel();
    const r = await handleReview(sample, { clientKey: "t", accessToken: null, verifyAccess: denied, reserveQuota: async () => ({ ok: true }) }, cfg, model);
    expect(r.status).toBe(401);
    expect(model.calls).toBe(0);
  });
  it("still refuses custom text even with a valid token", async () => {
    const body = JSON.stringify({ kind: "text", source: "paste", consent: true, pages: [{ id: "a", rotation: 0, text: "Calgary, Alberta. 1. Rent. Rent is $1 per month." }] });
    const r = await handleReview(body, { clientKey: "t", accessToken: "x", verifyAccess: granted, reserveQuota: async () => ({ ok: true }) }, cfg, countingModel());
    expect(r.status).toBe(403);
    expect(code(r)).toBe("public_mode_restricted");
  });
  it("fails closed when access is required but not configured", async () => {
    const bad = serverConfig({ ...demoEnv, LEASE_CHECK_ACCESS_AUD: "" }, true);
    expect(bad.ai.allowed).toBe(false);
    const r = await handleReview(sample, { clientKey: "t", verifyAccess: granted }, bad, countingModel());
    expect(r.status).toBe(503);
  });
});

describe("shared quota (real SQLite semantics)", () => {
  it("increments atomically and stops at the daily and total caps", async () => {
    const db = sqliteDb();
    const caps = { total: 3, daily: 2 };
    const d1 = new Date("2026-11-30T12:00:00Z");
    const d2 = new Date("2026-12-01T12:00:00Z");
    expect((await reserveReview(db, caps, d1)).ok).toBe(true);
    expect((await reserveReview(db, caps, d1)).ok).toBe(true);
    expect(await reserveReview(db, caps, d1)).toMatchObject({ ok: false, reason: expect.stringMatching(/Today/) });
    // The refused daily attempt still counted toward the total (conservative): 3 of 3 used.
    expect(await reserveReview(db, caps, d2)).toMatchObject({ ok: false, reason: expect.stringMatching(/used up/) });
  });
  it("blocks the model call once the quota is used, without calling the provider", async () => {
    const cfg = serverConfig(demoEnv, true);
    const db = sqliteDb();
    const model = countingModel();
    const ctx = { clientKey: "t", accessToken: "x", verifyAccess: granted, reserveQuota: () => reserveReview(db, cfg.globalQuota!) };
    expect((await handleReview(await approved(sampleObj, cfg, model, ctx), ctx, cfg, model)).status).toBe(200);
    expect((await handleReview(await approved(sampleObj, cfg, model, ctx), ctx, cfg, model)).status).toBe(200);
    const third = await handleReview(await approved(sampleObj, cfg, model, ctx), ctx, cfg, model);
    expect(third.status).toBe(429);
    expect(code(third)).toBe("quota_exhausted");
    expect(model.calls).toBe(2);
  });
  it("refuses AI reviews when the quota store is unavailable (fail closed)", async () => {
    const cfg = serverConfig(demoEnv, true);
    const model = countingModel();
    const ctx = { clientKey: "t", accessToken: "x", verifyAccess: granted };
    const r = await handleReview(await approved(sampleObj, cfg, model, ctx), ctx, cfg, model);
    expect(r.status).toBe(503);
    expect(model.calls).toBe(0);
  });
  it("the user-chosen fixture backup costs nothing and doesn't use quota", async () => {
    const cfg = serverConfig(demoEnv, true);
    let reserved = 0;
    const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02", fixtureBackup: true }), { clientKey: "t", accessToken: "x", verifyAccess: granted, reserveQuota: async () => (reserved++, { ok: true }) }, cfg, countingModel());
    expect(r.status).toBe(200);
    expect(reserved).toBe(0);
  });
  it("a hosted model call is attempted once (no paid retry)", async () => {
    const cfg = serverConfig(demoEnv, true);
    let calls = 0;
    const flaky: ReviewProvider = { id: "anthropic", model: "claude-sonnet-5-5", fixture: false, analyze: async () => { calls++; throw new ProviderError("malformed_output", "bad", true); } };
    const ctx = { clientKey: "t", accessToken: "x", verifyAccess: granted, reserveQuota: async () => ({ ok: true as const }) };
    const r = await handleReview(await approved(sampleObj, cfg, flaky, ctx), ctx, cfg, flaky);
    expect((r.body as { result: { status: string } }).result.status).toBe("failed");
    expect(calls).toBe(1);
  });
});

describe("cost caps before any call", () => {
  it("refuses a prompt over the input-token cap without calling the API", async () => {
    // A fake key: the size check runs before any network request, so nothing is sent.
    const provider = createAnthropicProvider({ apiKey: "sk-test-not-a-real-key", model: "claude-sonnet-5-5", maxInputTokens: 2_000 });
    const r = await runReview(pagesOf("L01"), { provider, timeoutMs: 500, maxAttempts: 1 });
    expect(r.status).toBe("failed");
    expect(r.failure?.code).toBe("input_too_large");
  });
  it("every built-in sample fits under the hosted input cap (except L13, long by design: reviewed in parts)", async () => {
    const { LEASES } = await import("../../src/fixtures/leases");
    let max = 0;
    for (const l of LEASES.filter((x) => !LONG_BY_DESIGN.has(x.id))) {
      const probe: ReviewProvider = { id: "anthropic", model: "probe", fixture: false, analyze: async (req: ProviderRequest) => { max = Math.max(max, estimateInputTokens(req)); throw new ProviderError("provider_error", "probe"); } };
      await runReview(l.pages.map((text, i) => ({ number: i + 1, text })), { provider: probe, maxAttempts: 1 });
    }
    expect(max).toBeGreaterThan(5_000);
    expect(max).toBeLessThanOrEqual(serverConfig(demoEnv, true).ai.maxInputTokens);
  });
  it("the input estimate is an upper bound on every prompt measured in the model run", async () => {
    const { readFileSync, existsSync } = await import("node:fs");
    const { join } = await import("node:path");
    const file = join(__dirname, "..", "..", "eval", "results", "latest-anthropic-claude-sonnet-5-5-structured.json");
    if (!existsSync(file)) return;
    const run = JSON.parse(readFileSync(file, "utf8")).runs[0];
    const { LEASES } = await import("../../src/fixtures/leases");
    for (const l of LEASES) {
      const s = run.scores.find((x: { lease: string }) => x.lease === l.id);
      const measured = (s?.usage.inputTokens ?? 0) + (s?.usage.cacheWriteTokens ?? 0) + (s?.usage.cacheReadTokens ?? 0);
      if (!measured) continue;
      let est = 0;
      const probe: ReviewProvider = { id: "anthropic", model: "probe", fixture: false, analyze: async (req: ProviderRequest) => { est = estimateInputTokens(req); throw new ProviderError("provider_error", "probe"); } };
      await runReview(l.pages.map((text, i) => ({ number: i + 1, text })), { provider: probe, maxAttempts: 1 });
      expect(est, l.id).toBeGreaterThanOrEqual(measured);
    }
  });
  it("prompt caching is only requested when the legal context is identical across reviews", async () => {
    const seen: (boolean | undefined)[] = [];
    const spy: ReviewProvider = { id: "anthropic", model: "spy", fixture: false, analyze: async (req) => { seen.push(req.cacheLegalContext); throw new ProviderError("provider_error", "spy"); } };
    for (const mode of ["bm25", "curated_all", "full_corpus"] as const) await runReview(pagesOf("L02"), { provider: spy, mode, maxAttempts: 1 });
    expect(seen).toEqual([false, false, true]);
  });
});
