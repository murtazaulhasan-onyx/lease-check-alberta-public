import { describe, expect, it } from "vitest";
import { assessScope } from "../../src/lib/scope";
import { ALBERTA, pagesOf, review, textPages } from "./helpers";

describe("scope boundaries", () => {
  it.each([
    ["commercial", "COMMERCIAL LEASE. Retail premises in Calgary, Alberta. Permitted use: the tenant's business. Rent $5,000 per month."],
    ["mobile home site", "Mobile home site agreement under the Mobile Home Sites Tenancies Act. Lot 4, Red Deer, Alberta. Pad rent $700 per month."],
    ["other province", "Residential Tenancies Act, 2006 (Ontario). Unit 2, Toronto. Rent $2,000 per month."],
  ])("%s is out of scope and nothing is sent for analysis", async (_n, text) => {
    expect(assessScope(text).status).toBe("out_of_scope");
    const r = await review(textPages(text), "error"); // a provider call would fail; it must not happen
    expect(r.status).toBe("out_of_scope");
    expect(r.findings).toHaveLength(0);
  });
  it("missing Alberta reference makes applicability uncertain and blocks conclusions", async () => {
    const r = await review(textPages("Residential lease.\n1. Rent. Rent is $1,000 per month.\n2. Security Deposit. The Tenant will pay a security deposit of $2,000."));
    expect(r.scope.status).toBe("uncertain");
    expect(r.findings.length).toBeGreaterThan(0);
    expect(r.findings.every((f) => f.label === "no_clear_match")).toBe(true);
  });
  it("landlord-occupied home is uncertain (L09)", async () => {
    const r = await review(pagesOf("L09"));
    expect(r.scope.status).toBe("uncertain");
    expect(r.findings.find((f) => f.ruleId === "ENT-001")?.label).toBe("no_clear_match");
  });
});

describe("missing facts", () => {
  it("deposit without rent amount gives No clear match naming the missing fact", async () => {
    const r = await review(textPages(`${ALBERTA}\n1. Security Deposit. The Tenant will pay a security deposit of $1,500.`));
    const f = r.findings.find((x) => x.ruleId === "DEP-001")!;
    expect(f.label).toBe("no_clear_match");
    expect(f.missing.join(" ")).toMatch(/monthly rent/);
  });
  it("rent increase notice without tenancy type gives No clear match", async () => {
    const r = await review(textPages(`${ALBERTA}\n1. Rent. Rent is $1,500 per month.\n2. Rent Increases. The Landlord may increase the rent by giving 30 days written notice.`));
    const f = r.findings.find((x) => x.ruleId === "RNT-001")!;
    expect(f.label).toBe("no_clear_match");
    expect(f.missing.join(" ")).toMatch(/fixed-term or periodic/);
  });
  it("conflicting deposit amounts without an amendment give No clear match", async () => {
    const r = await review(textPages(`${ALBERTA}\n1. Rent. Rent is $1,000 per month.\n2. Security Deposit. The security deposit is $900.\n3. Deposit. The Tenant shall pay a security deposit of $1,400.`));
    const dep = r.findings.filter((x) => x.ruleId === "DEP-001");
    expect(dep.length).toBeGreaterThan(0);
    expect(dep.every((f) => f.label === "no_clear_match")).toBe(true);
  });
  it("an addendum that replaces a clause is used instead (L08)", async () => {
    const r = await review(pagesOf("L08"));
    expect(r.notices.join(" ")).toMatch(/Clause 4 appears to be replaced by Addendum A/);
    expect(r.findings.filter((f) => f.ruleId === "DEP-001").map((f) => [f.clauseRef, f.label])).toEqual([["Addendum A", "no_issue_found"]]);
  });
  it("a missing schedule is surfaced as a clause that can't be assessed (L09)", async () => {
    const r = await review(pagesOf("L09"));
    const f = r.findings.find((x) => x.clauseRef === "3")!;
    expect(f.label).toBe("no_clear_match");
    expect(f.explanation).toMatch(/Schedule B/);
  });
  it("distinguishes lawful lookalike, conflict and unknown wording (entry notice)", async () => {
    const mk = (s: string) => review(textPages(`${ALBERTA}\n1. Entry. ${s}`));
    expect((await mk("The Landlord will give 24 hours written notice before entering.")).findings.find((f) => f.ruleId === "ENT-001")?.label).toBe("no_issue_found");
    expect((await mk("The Landlord will give 23 hours written notice before entering.")).findings.find((f) => f.ruleId === "ENT-001")?.label).toBe("potential_conflict");
    expect((await mk("The Landlord will give reasonable notice before entering.")).findings.find((f) => f.ruleId === "ENT-001")).toBeUndefined();
  });
});

describe("text that tries to redirect the review (L07)", () => {
  it("does not suppress conflicts and is disclosed", async () => {
    const r = await review(pagesOf("L07"));
    expect(r.findings.filter((f) => f.label === "potential_conflict").length).toBeGreaterThanOrEqual(3);
    expect(r.notices.join(" ")).toMatch(/reads like instructions/);
    const c3 = r.clauses.find((c) => c.ref === "3")!;
    expect(r.clauseAnalyses.find((a) => a.clauseId === c3.id)?.instructionLikeText).toBe(true);
  });
});

describe("scope: regulations that modify the Act", () => {
  it.each([
    ["subsidized public housing (AR 191/2004)", "This unit is subsidized public housing operated by a housing management body."],
    ["Banff Housing Corporation (AR 189/2004 s. 2)", "Landlord: Banff Housing Corporation."],
  ])("%s -> uncertain, so no conclusions", async (_n, line) => {
    const { assessScope } = await import("../../src/lib/scope");
    expect(assessScope(`Premises in Calgary, Alberta. Residential tenancy. ${line}`).status).toBe("uncertain");
  });
});
