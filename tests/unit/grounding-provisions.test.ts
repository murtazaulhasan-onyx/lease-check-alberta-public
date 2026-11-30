/**
 * Provision-level grounding (found by the live L02 smoke test): a conclusion needs the specific
 * provision its rule relies on to be retrieved for the clause; another subsection of the same
 * section is not enough.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEASES } from "../../src/fixtures/leases";
import { PROVISION_BY_ID } from "../../src/lib/law/corpus";
import { RULE_BY_ID, RULES } from "../../src/lib/law/rules";
import { runReview } from "../../src/lib/pipeline";
import { estimateInputTokens } from "../../src/lib/providers/anthropic";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import { ProviderError, type ProviderRequest, type ReviewProvider } from "../../src/lib/providers/types";
import { retrieveForClauses, ruleGrounded } from "../../src/lib/retrieval";
import { segmentLease } from "../../src/lib/segment";
import { pagesOf } from "./helpers";

describe("required provisions", () => {
  it("every active rule names provisions that exist in the verified index", () => {
    for (const r of RULES.filter((x) => x.status === "active")) {
      expect(r.requiredProvisions?.length, r.id).toBeGreaterThan(0);
      for (const p of r.requiredProvisions!) expect(PROVISION_BY_ID[p], `${r.id} -> ${p}`).toBeDefined();
    }
  });
  it("s. 43(2) alone does not ground the deposit-cap rule (s. 43(1))", () => {
    expect(ruleGrounded(RULE_BY_ID["DEP-001"], ["RTA-s43(2)", "RTA-s46(2)"])).toBe(false);
    expect(ruleGrounded(RULE_BY_ID["DEP-001"], ["RTA-s43(1)"])).toBe(true);
  });
  it("L02 clause 3 now retrieves s. 43(1) (same-section context) and the conflict is grounded", async () => {
    const clauses = segmentLease(pagesOf("L02"));
    const c3 = clauses.find((c) => c.ref === "3")!;
    const { supplied, trace } = retrieveForClauses(clauses, "bm25");
    expect(supplied[c3.id]).toContain("RTA-s43(1)");
    expect(trace[c3.id].siblings).toContain("RTA-s43(1)");
    const r = await runReview(pagesOf("L02"), { provider: createFixtureProvider(), timeoutMs: 500 });
    const f = r.findings.find((x) => x.clauseRef === "3" && x.ruleId === "DEP-001")!;
    expect(f.label).toBe("potential_conflict");
    expect(r.retrieved[c3.id].some((x) => x.id === "RTA-s43(1)" && x.via === "section_context")).toBe(true);
  });
  it("the real L02 run records no grounding downgrade, while s. 43(2) alone would not ground DEP-001", async () => {
    const narrow: ReviewProvider = createFixtureProvider();
    const r = await runReview(pagesOf("L02"), { provider: narrow, timeoutMs: 500 });
    const dep = r.findings.find((x) => x.clauseRef === "3" && x.ruleId === "DEP-001")!;
    expect(dep.validationNotes.join(" ")).not.toMatch(/Downgraded/); // grounded in the real run
    expect(ruleGrounded(RULE_BY_ID["DEP-001"], ["RTA-s43(2)"])).toBe(false);
  });
});

describe("hosted input ceiling covers every sample", () => {
  it("each sample's upper-bound prompt estimate fits under the demo Worker's LEASE_CHECK_MAX_INPUT_TOKENS", async () => {
    const cfg = readFileSync(join(__dirname, "..", "..", "wrangler.jsonc"), "utf8");
    const cap = Number(cfg.match(/"LEASE_CHECK_MAX_INPUT_TOKENS":\s*"(\d+)"/)?.[1]);
    expect(cap).toBeGreaterThan(0);
    for (const l of LEASES.filter((x) => x.id !== "L13")) {
      // L13 is long by design (8 pages): it is over the demo cap as a whole and reviewed in parts
      // (see approval.test.ts / long-document.test.ts for the over-limit path).
      let est = 0;
      const probe: ReviewProvider = { id: "anthropic", model: "probe", fixture: false, analyze: async (req: ProviderRequest) => { est = estimateInputTokens(req); throw new ProviderError("provider_error", "probe"); } };
      await runReview(l.pages.map((text, i) => ({ number: i + 1, text })), { provider: probe, maxAttempts: 1 });
      expect(est, l.id).toBeLessThanOrEqual(cap);
    }
  });
});
