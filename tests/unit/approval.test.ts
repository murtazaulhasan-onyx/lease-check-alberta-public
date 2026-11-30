/**
 * Cost approval at the API boundary: estimates come from the real request path; a paid review needs
 * an approval bound to the exact selection and cost settings; double submits can't start a second
 * paid call; quota is reserved only for a validated paid analysis; partial reviews are disclosed.
 * All with fake providers: no network, no spend.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { approvalDigest, pageRanges, parsePageRanges } from "../../src/lib/approval";
import { confirmationRecord } from "../../src/lib/confirmation";
import { missingReferences, prepareReview } from "../../src/lib/pipeline";
import { estimateInputTokens } from "../../src/lib/providers/anthropic";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import { PRICE_PER_MTOK } from "../../src/lib/providers/pricing";
import type { ReviewProvider } from "../../src/lib/providers/types";
import { segmentLease } from "../../src/lib/segment";
import { serverConfig } from "../../src/lib/server/config";
import { handleEstimate, handleReview } from "../../src/lib/server/handleReview";
import { d1Idempotency, resetMemoryIdempotency } from "../../src/lib/server/idempotency";
import type { QuotaDb } from "../../src/lib/server/quota";
import { resetRateLimiter } from "../../src/lib/server/rateLimit";
import { approved, newKey } from "./approve";
import { ALBERTA, pagesOf } from "./helpers";

const ai = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "anthropic", ANTHROPIC_MAX_TOKENS: "5600", LEASE_CHECK_MAX_INPUT_TOKENS: "24000", LEASE_CHECK_MAX_ATTEMPTS: "1", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120" }, false);
const aiQuota = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "anthropic", ANTHROPIC_MAX_TOKENS: "5600", LEASE_CHECK_MAX_INPUT_TOKENS: "24000", LEASE_CHECK_MAX_ATTEMPTS: "1", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120", LEASE_CHECK_GLOBAL_QUOTA_TOTAL: "10" }, false);
const fixtureCfg = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_RATE_LIMIT_PER_MIN: "120" }, false);
const code = (r: { body: unknown }) => (r.body as { error?: { code: string } }).error?.code;

function fakeModel() {
  const fx = createFixtureProvider();
  const m: ReviewProvider & { calls: number } = { id: "anthropic", model: "claude-sonnet-5-5", fixture: false, calls: 0, analyze: async (...a) => (m.calls++, fx.analyze(...a)) };
  return m;
}
const quota = () => {
  const q = { n: 0, reserve: async () => (q.n++, { ok: true as const }) };
  return q;
};
const textBody = (pages: { id: string; text: string; number?: number }[], extra: Record<string, unknown> = {}) => ({ kind: "text", source: "paste", consent: true, pages: pages.map((p) => ({ rotation: 0, ...p })), ...extra });
const longDoc = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    number: i + 1,
    text: `${i === 0 ? `${ALBERTA}\n` : ""}${i * 3 + 1}. Rent. Rent is $1,500 per month, payable on the first day of each month, and the Tenant will pay all utilities.\n${i * 3 + 2}. Security Deposit. The Tenant will pay a security deposit of $1,500 to be held in trust and returned within 10 days.\n${i * 3 + 3}. Entry. The Landlord may enter after giving 24 hours written notice, between 8 a.m. and 8 p.m.`,
  }));

beforeEach(() => {
  resetRateLimiter();
  resetMemoryIdempotency();
});

describe("estimate from the actual request path", () => {
  it("fixture mode costs nothing and sends nothing to Anthropic", async () => {
    const r = await handleEstimate(JSON.stringify({ kind: "sample", sampleId: "L02" }), "t", fixtureCfg, createFixtureProvider());
    const e = (r.body as { estimate: { maxBudgetUsd: number; sendsToAnthropic: boolean; fixture: boolean } }).estimate;
    expect(e).toMatchObject({ maxBudgetUsd: 0, sendsToAnthropic: false, fixture: true });
  });
  it("paid estimate = the built request's upper bound and full output allowance, expected below maximum", async () => {
    const r = await handleEstimate(JSON.stringify({ kind: "sample", sampleId: "L02" }), "t", ai, fakeModel());
    const e = (r.body as { estimate: { inputTokensUpper: number; maxBudgetUsd: number; expected: { usd: number }; capUsd: number; fits: boolean; model: string; pricingVersion: string; sendsToAnthropic: boolean } }).estimate;
    const req = prepareReview(pagesOf("L02")).req!;
    expect(e.inputTokensUpper).toBe(estimateInputTokens(req));
    const p = PRICE_PER_MTOK["claude-sonnet-5-5"];
    expect(e.maxBudgetUsd).toBeCloseTo((e.inputTokensUpper * p.input + 5600 * p.output) / 1e6, 4);
    expect(e.expected.usd).toBeLessThan(e.maxBudgetUsd);
    expect(e.capUsd).toBeCloseTo(0.104, 3); // unchanged demo ceiling
    expect(e).toMatchObject({ fits: true, model: "claude-sonnet-5-5", sendsToAnthropic: true });
    expect(e.pricingVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("estimates make no model call and reserve no quota", async () => {
    const m = fakeModel();
    await handleEstimate(JSON.stringify({ kind: "sample", sampleId: "L02" }), "t", ai, m);
    expect(m.calls).toBe(0);
  });
});

describe("approval binding", () => {
  it("a paid review without approval is refused before quota or the model", async () => {
    const m = fakeModel();
    const q = quota();
    const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02" }), { clientKey: "t", reserveQuota: q.reserve }, ai, m);
    expect(code(r)).toBe("approval_required");
    expect([m.calls, q.n]).toEqual([0, 0]);
  });
  it("an approval for different pages or text is stale", async () => {
    const m = fakeModel();
    const pages = [{ id: "a", text: `${ALBERTA}\n1. Rent. Rent is $1,000 per month.` }, { id: "b", text: "2. Deposit. The security deposit is $1,500." }];
    const ok = JSON.parse(await approved(textBody(pages), ai, m));
    const edited = { ...ok, pages: [ok.pages[0], { ...ok.pages[1], text: "2. Deposit. The security deposit is $1,400." }] };
    expect(code(await handleReview(JSON.stringify(edited), "t", ai, m))).toBe("approval_stale");
    const fewer = { ...ok, pages: [ok.pages[0]] };
    expect(code(await handleReview(JSON.stringify(fewer), "t", ai, m))).toBe("approval_stale");
    expect(m.calls).toBe(0);
  });
  it("a tampered digest or a lowered approved budget is rejected", async () => {
    const m = fakeModel();
    const ok = JSON.parse(await approved({ kind: "sample", sampleId: "L02" }, ai, m));
    expect(code(await handleReview(JSON.stringify({ ...ok, approval: { ...ok.approval, digest: "0".repeat(64) } }), "t", ai, m))).toBe("approval_stale");
    expect(code(await handleReview(JSON.stringify({ ...ok, approval: { ...ok.approval, maxBudgetUsd: 0.001 } }), "t", ai, m))).toBe("approval_stale");
    expect(m.calls).toBe(0);
  });
  it("the digest covers model and cost settings", async () => {
    const sel = { kind: "sample" as const, sampleId: "L02", pageNumbers: [1] };
    const base = { provider: "anthropic", model: "claude-sonnet-5-5", pricingVersion: "2026-11-20", mode: "bm25", maxOutputTokens: 5600, maxInputTokens: 24000, attempts: 1, capUsd: 0.104 };
    const d = await approvalDigest(sel, base);
    for (const change of [{ model: "claude-opus-5-5" }, { maxOutputTokens: 6000 }, { attempts: 2 }, { capUsd: 1 }, { pricingVersion: "2026-12-01" }])
      expect(await approvalDigest(sel, { ...base, ...change })).not.toBe(d);
  });
});

describe("one paid call per approval (idempotency)", () => {
  it("a repeated submit is refused: model called once, quota reserved once", async () => {
    const m = fakeModel();
    const q = quota();
    const body = await approved({ kind: "sample", sampleId: "L02" }, aiQuota, m);
    const ctx = { clientKey: "t", reserveQuota: q.reserve };
    expect((await handleReview(body, ctx, aiQuota, m)).status).toBe(200);
    expect(code(await handleReview(body, ctx, aiQuota, m))).toBe("duplicate_request");
    expect([m.calls, q.n]).toEqual([1, 1]);
  });
  it("two simultaneous submits (double click) start one analysis", async () => {
    const m = fakeModel();
    const body = await approved({ kind: "sample", sampleId: "L02" }, ai, m);
    const rs = await Promise.all([handleReview(body, "t", ai, m), handleReview(body, "t", ai, m)]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(m.calls).toBe(1);
  });
  it("the D1 claim is atomic (real SQLite)", async () => {
    const db = new DatabaseSync(":memory:");
    const q: QuotaDb = {
      prepare: (sql) => {
        const st = db.prepare(sql);
        return { bind: (...v) => ({ first: async <T,>() => (st.get(...(v as never[])) ?? null) as T | null, run: async () => st.run(...(v as never[])) }) };
      },
    };
    const store = d1Idempotency(q);
    const k = newKey();
    expect(await store.claim(k)).toBe(true);
    expect(await store.claim(k)).toBe(false);
    expect(await store.claim(newKey())).toBe(true);
  });
});

describe("over-limit selections", () => {
  it("a 30-page document is over the per-review limit; suggestions fit; nothing is spent or reserved", async () => {
    const m = fakeModel();
    const q = quota();
    const doc = longDoc(30);
    const est = await handleEstimate(JSON.stringify(textBody(doc, { totalPages: 30 })), "t", ai, m);
    const b = est.body as { estimate: { fits: boolean; reason: string }; suggestions: { label: string; pageNumbers: number[]; maxBudgetUsd: number }[] };
    expect(b.estimate.fits).toBe(false);
    expect(b.estimate.reason).toMatch(/limit/);
    expect(b.suggestions.length).toBeGreaterThan(0);
    for (const s of b.suggestions) {
      expect(s.maxBudgetUsd).toBeLessThanOrEqual(0.1041);
      const sub = doc.filter((p) => s.pageNumbers.includes(p.number));
      const e2 = await handleEstimate(JSON.stringify(textBody(sub, { totalPages: 30 })), "t", ai, m);
      expect((e2.body as { estimate: { fits: boolean } }).estimate.fits).toBe(true);
    }
    const r = await handleReview(JSON.stringify(textBody(doc, { totalPages: 30, approval: { digest: "0".repeat(64), maxBudgetUsd: 1, idempotencyKey: newKey() } })), { clientKey: "t", reserveQuota: q.reserve }, ai, m);
    expect(code(r)).toBe("over_limit");
    expect([m.calls, q.n]).toEqual([0, 0]);
  });
});

describe("pages: original numbers and partial-review disclosure", () => {
  it("findings keep original page numbers; the result discloses which pages were reviewed", async () => {
    const doc = longDoc(12);
    const pick = doc.filter((p) => [1, 2, 3].includes(p.number));
    const r = await handleReview(JSON.stringify(textBody(pick, { totalPages: 12 })), "t", fixtureCfg, createFixtureProvider());
    const res = (r.body as { result: { meta: { pages: { reviewed: number[]; total: number } }; notices: string[]; clauses: { page: number }[] } }).result;
    expect(res.meta.pages).toEqual({ reviewed: [1, 2, 3], total: 12 });
    expect(res.notices[0]).toMatch(/^Reviewed pages 1–3 of 12\. Pages 4–12 were not reviewed\. This is not an assessment of the whole lease\.$/);
    const later = doc.filter((p) => [5, 9].includes(p.number));
    const r2 = await handleReview(JSON.stringify(textBody([{ ...doc[0] }, ...later], { totalPages: 12 })), "t", fixtureCfg, createFixtureProvider());
    const res2 = (r2.body as { result: { clauses: { page: number }[]; notices: string[] } }).result;
    expect([...new Set(res2.clauses.map((c) => c.page))]).toEqual([1, 5, 9]);
    expect(res2.notices[0]).toMatch(/Reviewed pages 1, 5, 9 of 12/);
  });
  it("sample page selection sends only the chosen pages", async () => {
    const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L01", pageNumbers: [2] }), "t", fixtureCfg, createFixtureProvider());
    const res = (r.body as { result: { meta: { pages: { reviewed: number[]; total: number } } } }).result;
    expect(res.meta.pages).toEqual({ reviewed: [2], total: 2 });
  });
  it("pages out of order or repeated are refused", async () => {
    const r = await handleReview(JSON.stringify(textBody([{ id: "a", number: 2, text: `${ALBERTA} 1. Rent.` }, { id: "b", number: 1, text: "2. x" }])), "t", fixtureCfg, createFixtureProvider());
    expect(r.status).toBe(400);
  });
});

describe("photo confirmation with a page subset", () => {
  const pages = [
    { id: "a", rotation: 0, text: `${ALBERTA}\n1. Rent. Rent is $1,000 per month.` },
    { id: "b", rotation: 90, text: "2. Deposit. The security deposit is $1,500." },
    { id: "c", rotation: 0, text: "3. Entry. 24 hours written notice." },
  ];
  it("accepts confirmed pages 1 and 3; rejects an edited page or a moved page", async () => {
    const rec = await confirmationRecord(pages);
    const send = (ps: { id: string; rotation: number; text: string; number: number }[], pd = rec.pageDigests) =>
      handleReview(JSON.stringify({ kind: "text", source: "photo", consent: true, totalPages: 3, pages: ps, confirmation: { confirmed: true, digest: rec.digest, pageDigests: pd } }), "t", fixtureCfg, createFixtureProvider());
    expect((await send([{ ...pages[0], number: 1 }, { ...pages[2], number: 3 }])).status).toBe(200);
    expect(code(await send([{ ...pages[0], number: 1 }, { ...pages[2], text: "3. Entry. 12 hours notice.", number: 3 }]))).toBe("confirmation_required");
    expect(code(await send([{ ...pages[0], number: 1 }, { ...pages[2], number: 2 }]))).toBe("confirmation_required");
    expect(code(await send([{ ...pages[0], number: 1 }], [...rec.pageDigests.slice(0, 2), "f".repeat(64)]))).toBe("confirmation_required");
  });
});

describe("missing cross-references", () => {
  it("withholds conclusions on a clause that depends on an unreviewed clause or schedule", async () => {
    const r = await handleReview(
      JSON.stringify(textBody([{ id: "a", number: 1, text: `${ALBERTA}\n1. Rent. Rent is $1,000 per month.\n2. Deposit. The Tenant will pay a security deposit of $1,500, subject to the adjustment in clause 14 and Schedule B.` }], { totalPages: 4 })),
      "t",
      fixtureCfg,
      createFixtureProvider(),
    );
    const res = (r.body as { result: { findings: { clauseRef: string; ruleId: string; label: string; missing: string[] }[]; notices: string[] } }).result;
    const dep = res.findings.find((f) => f.clauseRef === "2" && f.ruleId === "DEP-001")!;
    expect(dep.label).toBe("no_clear_match");
    expect(dep.missing.join(" ")).toMatch(/clause 14/);
    expect(dep.missing.join(" ")).toMatch(/Schedule B/);
    expect(res.notices.join(" ")).toMatch(/refer to clause 14, Schedule B/);
  });
  it("ignores references to the Act and present clauses", () => {
    const clauses = segmentLease([{ number: 1, text: `${ALBERTA}\n1. Rent. Rent is $1,000.\n2. Notice. Notice is given under section 14 of the Act, and clause 1 applies.` }]);
    expect(missingReferences(clauses).size).toBe(0);
  });
});

describe("page range helpers", () => {
  it("formats and parses ranges", () => {
    expect(pageRanges([1, 2, 3, 5, 7, 8])).toBe("1–3, 5, 7–8");
    expect(parsePageRanges("1-3, 5", 10)).toEqual([1, 2, 3, 5]);
    expect(parsePageRanges("4-2", 10)).toBeNull();
    expect(parsePageRanges("11", 10)).toBeNull();
  });
});

describe("partial-review disclosure wording", () => {
  it("names reviewed and unreviewed pages; null when complete", async () => {
    const { partialDisclosure } = await import("../../src/lib/approval");
    expect(partialDisclosure({ reviewed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], total: 30 })).toBe("Reviewed pages 1–10 of 30. Pages 11–30 were not reviewed.");
    expect(partialDisclosure({ reviewed: [2], total: 2 })).toBe("Reviewed page 2 of 2. Page 1 was not reviewed.");
    expect(partialDisclosure({ reviewed: [1, 2], total: 2 })).toBeNull();
  });
  it("the letter carries the disclosure", async () => {
    const { buildLetter } = await import("../../src/lib/letter");
    const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02" }), "t", fixtureCfg, createFixtureProvider());
    const findings = (r.body as { result: { findings: import("../../src/lib/types").Finding[] } }).result.findings;
    expect(buildLetter(findings, { reviewed: [1], total: 3 })).toContain("Reviewed page 1 of 3. Pages 2–3 were not reviewed.");
    expect(buildLetter(findings)).not.toContain("were not reviewed");
  });
});
