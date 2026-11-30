import { describe, expect, it } from "vitest";
import { pagesOf, review } from "./helpers";

describe("provider output validation", () => {
  it("drops facts with fabricated quotes", async () => {
    const r = await review(pagesOf("L02"), "fabricated_quote");
    expect(r.validationIssues.some((v) => v.kind === "fabricated_quote")).toBe(true);
    expect(r.findings.flatMap((f) => f.evidence).some((e) => e.quote.includes("$9,999"))).toBe(false);
  });
  it("rejects unknown clause, rule and authority IDs", async () => {
    const r = await review(pagesOf("L02"), "unknown_ids");
    const kinds = r.validationIssues.map((v) => v.kind);
    expect(kinds).toContain("unknown_clause");
    expect(kinds.some((k) => k === "unknown_rule" || k === "unknown_authority")).toBe(true);
    expect(r.findings.some((f) => f.ruleId === "DEP-999")).toBe(false);
  });
  it("never turns an unsupported candidate conclusion into a validated result", async () => {
    const r = await review(pagesOf("L02"), "unsupported_conclusion");
    expect(r.validationIssues.some((v) => v.kind === "unsupported_conclusion")).toBe(true);
    const f = r.findings.find((x) => x.clauseId === r.clauses[0].id && x.ruleId === "ENT-001");
    expect(["research_lead", "no_clear_match"]).toContain(f?.label);
    expect(f?.origin).toBe("model_suggestion");
  });
  it("downgrades contradictory results", async () => {
    const r = await review(pagesOf("L02"), "contradictory");
    expect(r.validationIssues.some((v) => v.kind === "contradictory")).toBe(true);
    expect(r.findings.find((f) => f.ruleId === "DEP-001")?.label).toBe("no_clear_match");
  });
  it("fails visibly on malformed output after bounded retries", async () => {
    const r = await review(pagesOf("L02"), "malformed");
    expect(r.status).toBe("failed");
    expect(r.failure?.code).toBe("malformed_output");
    expect(r.meta.attempts).toBe(2);
    expect(r.findings).toHaveLength(0);
  });
  it("fails visibly on provider timeout", async () => {
    const r = await review(pagesOf("L02"), "timeout");
    expect(r.status).toBe("failed");
    expect(r.failure?.code).toBe("provider_timeout");
    expect(r.meta.attempts).toBe(2);
  });
  it("fails visibly on provider error", async () => {
    const r = await review(pagesOf("L02"), "error");
    expect(r.failure?.code).toBe("provider_error");
  });
});
