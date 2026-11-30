import { describe, expect, it } from "vitest";
import { CORPUS_VERSION } from "../../src/lib/law/authorities";
import { RULESET_VERSION } from "../../src/lib/law/rules";
import { ALBERTA_RULESET_VERSION, JURISDICTION_BY_ID, JURISDICTIONS, isSupportedJurisdiction } from "../../src/lib/jurisdictions";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import { serverConfig } from "../../src/lib/server/config";
import { handleReview } from "../../src/lib/server/handleReview";

const local = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_RATE_LIMIT_PER_MIN: "100" }, false);

describe("jurisdiction registry", () => {
  it("Alberta is the only supported jurisdiction and points at the current corpus and rule set", () => {
    expect(JURISDICTIONS.filter((j) => j.status === "supported").map((j) => j.id)).toEqual(["AB"]);
    expect(JURISDICTION_BY_ID.AB.corpusVersion).toBe(CORPUS_VERSION);
    expect(ALBERTA_RULESET_VERSION).toBe(RULESET_VERSION);
    expect(isSupportedJurisdiction(undefined)).toBe(true);
    expect(isSupportedJurisdiction("ON")).toBe(false);
    expect(isSupportedJurisdiction("XX")).toBe(false);
  });
  it("the review endpoint refuses any other jurisdiction before doing anything else", async () => {
    for (const j of ["BC", "ON", "XX"]) {
      const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02", jurisdiction: j }), "t", local, createFixtureProvider());
      expect(r.status).toBe(422);
      expect((r.body as { error: { code: string } }).error.code).toBe("jurisdiction_unsupported");
    }
    const ok = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02", jurisdiction: "AB" }), "t", local, createFixtureProvider());
    expect(ok.status).toBe(200);
    expect((ok.body as { result: { meta: { jurisdiction: string } } }).result.meta.jurisdiction).toBe("AB");
  });
});
