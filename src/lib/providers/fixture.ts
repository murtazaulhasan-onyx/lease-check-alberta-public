/**
 * FIXTURE provider: deterministic, offline, no credentials. It uses pattern-based extraction
 * instead of a model and is always labeled "Fixture mode" in the UI and reports.
 *
 * Fault injection (tests only; never reachable from the public API) simulates provider failures.
 */
import { analyzeClausesHeuristically } from "../extract/heuristic";
import { toRaw } from "./schema";
import { ProviderError, type ProviderRequest, type ProviderResponse, type ReviewProvider } from "./types";

export type FixtureFault = "none" | "timeout" | "malformed" | "fabricated_quote" | "unknown_ids" | "unsupported_conclusion" | "contradictory" | "error";

export function createFixtureProvider(fault: FixtureFault = "none"): ReviewProvider {
  return {
    id: "fixture",
    model: "fixture-heuristic-v1",
    fixture: true,
    async analyze(req: ProviderRequest, { signal }): Promise<ProviderResponse> {
      if (fault === "timeout") {
        await new Promise((_, reject) => signal.addEventListener("abort", () => reject(new ProviderError("provider_timeout", "Timed out", true)), { once: true }));
      }
      if (fault === "error") throw new ProviderError("provider_error", "Simulated provider error", true);
      if (fault === "malformed") return { raw: { clauses: "not-an-array" }, usage: {}, model: "fixture-heuristic-v1" };

      const out = analyzeClausesHeuristically(req.clauses.map((c) => ({ ...c, start: 0, end: c.text.length })));
      const raw = toRaw(out);
      const first = req.clauses[0];
      if (fault === "fabricated_quote" && raw.facts.length) {
        raw.facts[0] = { ...raw.facts[0], quote: "The tenant agrees to pay a $9,999 security deposit." };
      }
      if (fault === "unknown_ids" && first) {
        raw.facts.push({ ...(raw.facts[0] ?? { name: "late_fee", kind: "bool", number: null, unit: null, bool: true, text: null, start_hour: null, end_hour: null, quote: first.text.slice(0, 20) }), clause_id: "c999" });
        raw.candidate_findings.push({ clause_id: first.id, rule_id: "DEP-999", label: "potential_conflict", authority_ids: ["RTA-s999"], quote: first.text.slice(0, 30), rationale: "Invented" });
      }
      if (fault === "unsupported_conclusion" && first) {
        raw.candidate_findings.push({ clause_id: first.id, rule_id: "ENT-001", label: "potential_conflict", authority_ids: req.supplied[first.id] ?? [], quote: first.text.slice(0, 40), rationale: "Model claims a conflict without supporting facts." });
      }
      if (fault === "contradictory") {
        const f = raw.facts.find((x) => x.name === "security_deposit");
        if (f) {
          const auth = req.supplied[f.clause_id] ?? [];
          raw.candidate_findings.push(
            { clause_id: f.clause_id, rule_id: "DEP-001", label: "potential_conflict", authority_ids: auth, quote: f.quote, rationale: "A" },
            { clause_id: f.clause_id, rule_id: "DEP-001", label: "no_issue_found", authority_ids: auth, quote: f.quote, rationale: "B" },
          );
        }
      }
      return { raw, usage: {}, model: "fixture-heuristic-v1" };
    },
  };
}

/**
 * SCRIPTED provider (tests only): returns exactly the raw output a test supplies, so validation of
 * model behaviour (bad citations, injected instructions, unsupported claims) can be tested without
 * a model. Labeled as fixture output; never selectable by server configuration.
 */
export function createScriptedProvider(script: (req: ProviderRequest) => unknown, model = "scripted-test"): ReviewProvider {
  return {
    id: "scripted",
    model,
    fixture: true,
    async analyze(req: ProviderRequest): Promise<ProviderResponse> {
      return { raw: script(req), usage: {}, model };
    },
  };
}

/** Fixture output as raw schema JSON, for scripted tests that modify a realistic baseline. */
export function fixtureRaw(req: ProviderRequest) {
  return toRaw(analyzeClausesHeuristically(req.clauses.map((c) => ({ ...c, start: 0, end: c.text.length }))));
}
