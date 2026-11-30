import { describe, expect, it } from "vitest";
import { LEASE_BY_ID } from "../../src/fixtures/leases";
import { previewData } from "../../src/lib/preview";

describe("landing preview data (synthetic L03, app's own rule checks)", () => {
  it("highlights real findings with verbatim quotes and law from the verified index", async () => {
    const d = await previewData();
    const lease = LEASE_BY_ID.L03.pages.join("\n");
    expect(d.findings.length).toBeGreaterThanOrEqual(3);
    expect(d.findings.some((f) => f.label === "potential_conflict")).toBe(true);
    expect(d.findings.some((f) => f.label === "no_issue_found")).toBe(true);
    for (const f of d.findings) {
      expect(lease).toContain(f.quote);
      expect(f.law.url).toMatch(/kings-printer\.alberta\.ca/);
      expect(f.law.text.length).toBeGreaterThan(20);
    }
    // Clause text is preserved exactly when the parts are joined.
    for (const c of d.clauses) expect(lease).toContain(c.parts.map((p) => p.text).join(""));
    const dep = d.findings.find((f) => f.key.endsWith("DEP-001"))!;
    expect(dep.law.provision).toBe("s. 43(1)");
    expect(dep.law.text).toContain("greater than one month’s rent");
  });
});
