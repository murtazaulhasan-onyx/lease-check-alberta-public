/**
 * The synthetic 30-page document: over the demo's per-review limit as a whole, the first 10 pages
 * fit, and a review of pages 1-10 discloses the unreviewed pages and withholds a conclusion on a
 * clause that depends on Schedule B (page 28). Fake providers only.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import type { ReviewProvider } from "../../src/lib/providers/types";
import { serverConfig } from "../../src/lib/server/config";
import { handleEstimate, handleReview } from "../../src/lib/server/handleReview";
import { resetMemoryIdempotency } from "../../src/lib/server/idempotency";
import { resetRateLimiter } from "../../src/lib/server/rateLimit";
import { LIMITS } from "../../src/lib/limits";
import { longLeasePages } from "../fixtures/long-lease";

const demoCaps = { ANTHROPIC_MAX_TOKENS: "5600", LEASE_CHECK_MAX_INPUT_TOKENS: "24000", LEASE_CHECK_MAX_ATTEMPTS: "1", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120" };
const ai = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "anthropic", ...demoCaps }, false);
const fixtureCfg = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120" }, false);
const model: ReviewProvider = { id: "anthropic", model: "claude-sonnet-5-5", fixture: false, analyze: async () => { throw new Error("no model calls in this test"); } };
const pages = longLeasePages();
const body = (nums: number[]) => JSON.stringify({ kind: "text", source: "paste", consent: true, totalPages: pages.length, pages: nums.map((n) => ({ id: `p${n}`, rotation: 0, number: n, text: pages[n - 1] })) });
const all = pages.map((_, i) => i + 1);
const first10 = all.slice(0, 10);

beforeEach(() => {
  resetRateLimiter();
  resetMemoryIdempotency();
});

describe("synthetic 30-page document", () => {
  it("is within the input limits (30 pages, under the character cap)", () => {
    expect(pages).toHaveLength(30);
    expect(pages.reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(LIMITS.maxTotalChars);
    expect(pages[27]).toMatch(/^SCHEDULE B/);
  });
  it("at the course-demo caps only a short prefix fits: the suggestion is the largest prefix, never a silent cut", async () => {
    // Retrieved law grows with the number of clauses, so dense pages fill the 24k-token demo cap fast.
    const r = await handleEstimate(body(all), "t", ai, model);
    const b = r.body as { estimate: { fits: boolean; reason: string }; suggestions: { label: string; pageNumbers: number[]; maxBudgetUsd: number }[] };
    expect(b.estimate.fits).toBe(false);
    expect(b.estimate.reason).toMatch(/input tokens/);
    expect(b.suggestions).toHaveLength(1);
    expect(b.suggestions[0].label).toMatch(/largest that fits/);
    expect(b.suggestions[0].maxBudgetUsd).toBeLessThanOrEqual(0.104);
  });
  it("with a larger pilot ceiling (configured server-side), the first 10 pages are suggested and fit", async () => {
    const pilotLike = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "anthropic", ...demoCaps, LEASE_CHECK_MAX_INPUT_TOKENS: "60000", LEASE_CHECK_MAX_REVIEW_USD: "0.25" }, false);
    const r = await handleEstimate(body(all), "t", pilotLike, model);
    const b = r.body as { estimate: { fits: boolean }; suggestions: { label: string; pageNumbers: number[] }[] };
    expect(b.estimate.fits).toBe(false);
    expect(b.suggestions[0]).toMatchObject({ label: "First 10 pages", pageNumbers: first10 });
    const r10 = await handleEstimate(body(first10), "t", pilotLike, model);
    const e = (r10.body as { estimate: { fits: boolean; pages: number[]; totalPages: number; maxBudgetUsd: number } }).estimate;
    expect(e).toMatchObject({ fits: true, pages: first10, totalPages: 30 });
    expect(e.maxBudgetUsd).toBeLessThanOrEqual(0.25);
  });
  it("a review of pages 1-10 discloses pages 11-30 and withholds the Schedule B deposit", async () => {
    const r = await handleReview(body(first10), "t", fixtureCfg, createFixtureProvider());
    const res = (r.body as { result: { notices: string[]; meta: { pages: { reviewed: number[]; total: number } }; findings: { ruleId: string; label: string; page: number; missing: string[] }[] } }).result;
    expect(res.meta.pages).toEqual({ reviewed: first10, total: 30 });
    expect(res.notices[0]).toBe("Reviewed pages 1–10 of 30. Pages 11–30 were not reviewed. This is not an assessment of the whole lease.");
    expect(res.findings.find((f) => f.ruleId === "ENT-001")).toMatchObject({ label: "potential_conflict", page: 2 });
    const dep = res.findings.find((f) => f.ruleId === "DEP-001" && f.page === 3)!;
    expect(dep.label).toBe("no_clear_match");
    expect(dep.missing.join(" ")).toMatch(/Schedule B/);
  });
  it("with Schedule B included, the deposit clause is no longer withheld for missing context", async () => {
    const r = await handleReview(body([...first10, 28]), "t", fixtureCfg, createFixtureProvider());
    const res = (r.body as { result: { findings: { ruleId: string; page: number; missing: string[] }[] } }).result;
    const dep = res.findings.find((f) => f.ruleId === "DEP-001" && f.page === 3)!;
    expect(dep.missing.join(" ")).not.toMatch(/Schedule B/);
  });
});

describe("L13 at the course-demo cap", () => {
  const l13 = (nums: number[]) =>
    JSON.stringify({ kind: "sample", sampleId: "L13", pageNumbers: nums });
  it("the whole lease is over the cap; a 10-page-style request is re-estimated and a smaller range suggested", async () => {
    const r = await handleEstimate(l13([1, 2, 3, 4, 5, 6, 7, 8]), "t", ai, model);
    const b = r.body as { estimate: { fits: boolean; pages: number[]; inputTokensUpper: number }; suggestions: { label: string; pageNumbers: number[]; maxBudgetUsd: number }[] };
    expect(b.estimate.fits).toBe(false);
    expect(b.estimate.pages).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(b.suggestions[0].pageNumbers).toEqual([1]);
    expect(b.suggestions[0].maxBudgetUsd).toBeLessThanOrEqual(0.104);
    const one = await handleEstimate(l13([1]), "t", ai, model);
    expect((one.body as { estimate: { fits: boolean } }).estimate.fits).toBe(true);
  });
  it("30-page document: selecting the first 10 pages at the demo cap is re-estimated and still refused, with a smaller range", async () => {
    const r = await handleEstimate(body(first10), "t", ai, model);
    const b = r.body as { estimate: { fits: boolean; pages: number[] }; suggestions: { pageNumbers: number[] }[] };
    expect(b.estimate).toMatchObject({ fits: false, pages: first10 });
    expect(b.suggestions[0].pageNumbers.length).toBeLessThan(10);
  });
});
