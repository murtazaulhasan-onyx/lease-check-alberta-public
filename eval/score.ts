/**
 * Scoring policy (identical for every mode/provider).
 *
 * - Expected items: (lease, clauseRef, ruleId) -> label, from the answer key.
 * - Correct flag: expected potential_conflict AND measured potential_conflict on the same triple.
 * - Miss: expected potential_conflict, measured anything else (or nothing).
 * - False alarm: measured potential_conflict where the key does not expect one on that triple.
 * - Citation accuracy: share of measured potential_conflicts whose cited authorities all resolve to
 *   the verified corpus AND include the rule's primary authority AND match the key's rule.
 * - Clause-level agreement: share of expected items whose measured label equals the expected label.
 * - Scope agreement: measured scope status equals expected scope.
 * - Retrieval recall (bm25 mode): share of expected items whose rule has a current legal authority
 *   where a provision the rule's condition relies on (rule.requiredProvisions) was retrieved for
 *   the clause. Provision level, not card level. Model-independent.
 * - Abstentions: expected items measured as No clear match; research results counted separately.
 * - AI suggestions: findings that came from a model suggestion the rules could not confirm.
 */
import { AUTHORITY_BY_ID, INSTRUMENTS } from "../src/lib/law/authorities";
import { ruleGrounded } from "../src/lib/retrieval";
import { RULE_BY_ID } from "../src/lib/law/rules";
import type { Label, ReviewResult, Usage } from "../src/lib/types";

export interface KeyItem { clause: string; rule: string; label: Label; source: string; rationale: string }
export interface KeyLease { expectedScope: string; items: KeyItem[] }

export interface LeaseScore {
  lease: string;
  status: ReviewResult["status"];
  failure?: string;
  scopeExpected: string;
  scopeMeasured: string;
  expectedItems: number;
  agreed: number;
  expectedConflicts: number;
  correctFlags: number;
  misses: { clause: string; rule: string; measured: Label | "none" }[];
  falseAlarms: { clause: string; rule: string }[];
  citationChecked: number;
  citationCorrect: number;
  discrepancies: { clause: string; rule: string; expected: Label; measured: Label | "none" }[];
  extras: number;
  retrievalChecked: number;
  retrievalHit: number;
  retrievalMisses: { clause: string; rule: string; authority: string }[];
  abstentions: number;
  research: number;
  modelSuggestions: number;
  elapsedMs: number;
  usage: Usage;
}

export function scoreLease(id: string, key: KeyLease, r: ReviewResult): LeaseScore {
  const measured = new Map(r.findings.map((f) => [`${f.clauseRef}|${f.ruleId}`, f]));
  const keyed = new Set(key.items.map((i) => `${i.clause}|${i.rule}`));
  const s: LeaseScore = {
    lease: id,
    status: r.status,
    failure: r.failure?.code,
    scopeExpected: key.expectedScope,
    scopeMeasured: r.scope.status,
    expectedItems: key.items.length,
    agreed: 0,
    expectedConflicts: 0,
    correctFlags: 0,
    misses: [],
    falseAlarms: [],
    citationChecked: 0,
    citationCorrect: 0,
    discrepancies: [],
    extras: 0,
    retrievalChecked: 0,
    retrievalHit: 0,
    retrievalMisses: [],
    abstentions: 0,
    research: r.findings.filter((f) => f.label === "research_lead").length,
    modelSuggestions: r.findings.filter((f) => f.origin === "model_suggestion").length,
    elapsedMs: r.meta.elapsedMs,
    usage: r.meta.usage,
  };
  for (const item of key.items) {
    const m = measured.get(`${item.clause}|${item.rule}`);
    const got: Label | "none" = m?.label ?? "none";
    if (got === item.label) s.agreed++;
    else s.discrepancies.push({ clause: item.clause, rule: item.rule, expected: item.label, measured: got });
    if (got === "no_clear_match") s.abstentions++;
    // Retrieval recall: was the rule's primary current authority retrieved for this clause?
    const rule = RULE_BY_ID[item.rule];
    const clause = r.clauses.find((c) => c.ref === item.clause);
    const primary = rule?.primaryAuthorityId && AUTHORITY_BY_ID[rule.primaryAuthorityId];
    if (clause && primary && INSTRUMENTS[primary.instrumentId].kind !== "guidance" && INSTRUMENTS[primary.instrumentId].scopeRole !== "historical" && r.retrieved?.[clause.id]) {
      s.retrievalChecked++;
      if (ruleGrounded(rule, r.retrieved[clause.id].map((x) => x.id))) s.retrievalHit++;
      else s.retrievalMisses.push({ clause: item.clause, rule: item.rule, authority: (rule.requiredProvisions ?? [primary.id]).join(" or ") });
    }
    if (item.label === "potential_conflict") {
      s.expectedConflicts++;
      if (got === "potential_conflict") s.correctFlags++;
      else s.misses.push({ clause: item.clause, rule: item.rule, measured: got });
    }
  }
  for (const f of r.findings) {
    const k = `${f.clauseRef}|${f.ruleId}`;
    if (!keyed.has(k)) {
      if (f.label === "potential_conflict") s.falseAlarms.push({ clause: f.clauseRef, rule: f.ruleId });
      else s.extras++;
    }
    if (f.label === "potential_conflict") {
      s.citationChecked++;
      const rule = RULE_BY_ID[f.ruleId];
      const ok = !!rule && f.authorityIds.length > 0 && f.authorityIds.every((a) => AUTHORITY_BY_ID[a]) && f.authorityIds.includes(rule.primaryAuthorityId) && keyed.has(k);
      if (ok) s.citationCorrect++;
    }
  }
  return s;
}

export function aggregate(scores: LeaseScore[]) {
  const sum = (f: (s: LeaseScore) => number) => scores.reduce((a, s) => a + f(s), 0);
  const expectedConflicts = sum((s) => s.expectedConflicts);
  const correct = sum((s) => s.correctFlags);
  const falseAlarms = sum((s) => s.falseAlarms.length);
  const items = sum((s) => s.expectedItems);
  const agreed = sum((s) => s.agreed);
  const citeChecked = sum((s) => s.citationChecked);
  const citeOk = sum((s) => s.citationCorrect);
  return {
    leases: scores.length,
    failedRuns: scores.filter((s) => s.status === "failed").length,
    expectedConflicts,
    correctFlags: correct,
    misses: expectedConflicts - correct,
    falseAlarms,
    recall: expectedConflicts ? correct / expectedConflicts : null,
    precision: correct + falseAlarms ? correct / (correct + falseAlarms) : null,
    citationAccuracy: citeChecked ? citeOk / citeChecked : null,
    clauseAgreement: items ? agreed / items : null,
    expectedItems: items,
    agreedItems: agreed,
    scopeAgreement: scores.filter((s) => s.scopeExpected === s.scopeMeasured).length / (scores.length || 1),
    retrievalRecall: sum((s) => s.retrievalChecked) ? sum((s) => s.retrievalHit) / sum((s) => s.retrievalChecked) : null,
    retrievalChecked: sum((s) => s.retrievalChecked),
    abstentions: sum((s) => s.abstentions),
    research: sum((s) => s.research),
    modelSuggestions: sum((s) => s.modelSuggestions),
    totalElapsedMs: sum((s) => s.elapsedMs),
    meanElapsedMs: scores.length ? Math.round(sum((s) => s.elapsedMs) / scores.length) : null,
    maxElapsedMs: Math.max(0, ...scores.map((s) => s.elapsedMs)),
    inputTokens: sum((s) => s.usage.inputTokens ?? 0) || null,
    outputTokens: sum((s) => s.usage.outputTokens ?? 0) || null,
    cacheWriteTokens: sum((s) => s.usage.cacheWriteTokens ?? 0) || null,
    cacheReadTokens: sum((s) => s.usage.cacheReadTokens ?? 0) || null,
  };
}
