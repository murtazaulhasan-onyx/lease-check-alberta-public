import { describe, expect, it } from "vitest";
import { LEASES } from "../../src/fixtures/leases";
import { answerKey, pagesOf, review } from "./helpers";

/**
 * Known, recorded fixture-mode gaps (held-out leases, and newly added leases not yet tuned) (see eval/results). The answer key is NOT
 * changed to hide them; this list pins them so any change (better or worse) is noticed.
 */
const KNOWN_FIXTURE_GAPS: Record<string, string[]> = {
  // Plain-language paraphrases: the wording patterns don't recognise them (a model run is the real test).
  L12: ["3|DEP-001", "4|ENT-001", "5|RNT-001"],
  // L13 (added 2026-11-21, key drafted before measuring): rent in a lettered sub-clause not found
  // (DEP-001), deposit top-up and 10-day return wording not matched (DEP-002, DEP-003), and BM25
  // retrieval misses s. 45(1) and s. 15 (DEP-005, END-001). Recorded, not tuned.
  L13: ["6|DEP-001", "6|DEP-002", "6|DEP-003", "6|DEP-005", "17|END-001"],
};

// Verifies the clean lease and demo leases independently of the UI, in every retrieval mode.
describe.each(["bm25", "curated_all", "full_corpus"] as const)("golden leases (%s)", (mode) => {
  for (const lease of LEASES.filter((l) => !KNOWN_FIXTURE_GAPS[l.id])) {
    it(`${lease.id} matches the draft answer key`, async () => {
      const r = await review(pagesOf(lease.id), "none", mode);
      const key = answerKey.leases[lease.id];
      expect(r.scope.status).toBe(key.expectedScope);
      for (const item of key.items) {
        const f = r.findings.find((x) => x.clauseRef === item.clause && x.ruleId === item.rule);
        expect({ id: `${item.clause}/${item.rule}`, label: f?.label }).toEqual({ id: `${item.clause}/${item.rule}`, label: item.label });
      }
      const expectedConflicts = new Set(key.items.filter((i: { label: string }) => i.label === "potential_conflict").map((i: { clause: string; rule: string }) => `${i.clause}|${i.rule}`));
      const falseAlarms = r.findings.filter((f) => f.label === "potential_conflict" && !expectedConflicts.has(`${f.clauseRef}|${f.ruleId}`));
      expect(falseAlarms).toEqual([]);
    });
  }
});

describe("recorded fixture gaps on held-out leases", () => {
  for (const [id, gaps] of Object.entries(KNOWN_FIXTURE_GAPS)) {
    it(`${id}: misses exactly the recorded items, with no false alarms`, async () => {
      const r = await review(pagesOf(id));
      const key = answerKey.leases[id];
      const wrong = key.items
        .filter((i: { clause: string; rule: string; label: string }) => r.findings.find((f) => f.clauseRef === i.clause && f.ruleId === i.rule)?.label !== i.label)
        .map((i: { clause: string; rule: string }) => `${i.clause}|${i.rule}`);
      expect(wrong.sort()).toEqual([...gaps].sort());
      const expectedConflicts = new Set(key.items.filter((i: { label: string }) => i.label === "potential_conflict").map((i: { clause: string; rule: string }) => `${i.clause}|${i.rule}`));
      expect(r.findings.filter((f) => f.label === "potential_conflict" && !expectedConflicts.has(`${f.clauseRef}|${f.ruleId}`))).toEqual([]);
    });
  }
});

describe("clean lease", () => {
  it("has zero potential conflicts and completed checks", async () => {
    const r = await review(pagesOf("L01"));
    expect(r.findings.filter((f) => f.label === "potential_conflict")).toHaveLength(0);
    expect(r.coverage.filter((c) => c.state === "completed").length).toBeGreaterThanOrEqual(10);
    expect(r.meta.fixtureMode).toBe(true);
  });
});

describe("every conflict is grounded", () => {
  it("cites supplied, known authorities and quotes the confirmed text", async () => {
    for (const lease of LEASES) {
      const pages = pagesOf(lease.id);
      const r = await review(pages);
      const all = pages.map((p) => p.text).join("\n");
      for (const f of r.findings.filter((x) => x.label === "potential_conflict")) {
        expect(f.authorityIds.length).toBeGreaterThan(0);
        for (const e of f.evidence) expect(all.replace(/\s+/g, " ")).toContain(e.quote.replace(/\s+/g, " "));
      }
    }
  });
});
