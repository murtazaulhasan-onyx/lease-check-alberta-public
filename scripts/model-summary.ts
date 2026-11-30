/**
 * Writes a compact summary of a saved model evaluation for the /evaluation page.
 *   npx tsx scripts/model-summary.ts [eval/results/latest-anthropic-claude-sonnet-5-5-structured.json]
 * No model calls. Cost includes prompt-cache writes/reads at list price.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { estimateCostUsd, PRICING_CHECKED } from "../src/lib/providers/pricing";
import type { Usage } from "../src/lib/types";

const file = process.argv[2] ?? join(__dirname, "..", "eval", "results", "latest-anthropic-claude-sonnet-5-5-structured.json");
const j = JSON.parse(readFileSync(file, "utf8"));
type Score = { lease: string; status: string; agreed: number; expectedItems: number; correctFlags: number; expectedConflicts: number; falseAlarms: unknown[]; usage: Usage; elapsedMs: number; discrepancies: { clause: string; rule: string; expected: string; measured: string }[]; retrievalMisses: { clause: string; rule: string; authority: string }[] };

const runs = j.runs.map((r: { mode: string; scores: Score[] }) => {
  const s = r.scores;
  const sum = (f: (x: Score) => number) => s.reduce((a, x) => a + f(x), 0);
  const costs = s.map((x) => estimateCostUsd(j.meta.model, x.usage) ?? 0);
  const ai = s.filter((x) => x.usage.inputTokens || x.usage.outputTokens);
  return {
    mode: r.mode,
    correctFlags: sum((x) => x.correctFlags),
    expectedConflicts: sum((x) => x.expectedConflicts),
    falseAlarms: sum((x) => x.falseAlarms.length),
    agreed: sum((x) => x.agreed),
    expectedItems: sum((x) => x.expectedItems),
    failedRuns: s.filter((x) => x.status === "failed").length,
    inputTokens: sum((x) => x.usage.inputTokens ?? 0),
    outputTokens: sum((x) => x.usage.outputTokens ?? 0),
    cacheWriteTokens: sum((x) => x.usage.cacheWriteTokens ?? 0),
    costUsd: Number(costs.reduce((a, c) => a + c, 0).toFixed(4)),
    aiReviews: ai.length,
    meanLatencyMs: Math.round(ai.reduce((a, x) => a + x.elapsedMs, 0) / (ai.length || 1)),
    maxLatencyMs: Math.max(0, ...ai.map((x) => x.elapsedMs)),
    perLease: s.map((x) => ({ lease: x.lease, status: x.status, agreed: x.agreed, expectedItems: x.expectedItems, flags: x.correctFlags, expectedConflicts: x.expectedConflicts, falseAlarms: x.falseAlarms.length })),
    discrepancies: s.flatMap((x) => [
      ...x.discrepancies.map((d) => `${x.lease} clause ${d.clause} ${d.rule}: expected ${d.expected}, measured ${d.measured}`),
      ...x.retrievalMisses.map((d) => `${x.lease} clause ${d.clause} ${d.rule}: retrieval miss (${d.authority} not retrieved)`),
    ]),
  };
});

const out = {
  source: file.replace(/^.*eval[\\/]results[\\/]/, "eval/results/"),
  generatedAt: j.meta.generatedAt,
  commit: j.meta.commit,
  provider: j.meta.provider,
  model: j.meta.model,
  promptVariant: j.meta.promptVariant,
  promptVersion: j.meta.promptVersion,
  effort: j.meta.effort,
  rulesetVersion: j.meta.rulesetVersion,
  corpusVersion: j.meta.corpusVersion,
  retrievalVersion: j.meta.retrievalVersion,
  fixtureVersion: j.meta.fixtureVersion,
  answerKeyFrozen: j.meta.answerKeyFrozen,
  pricingChecked: PRICING_CHECKED,
  runs,
};
writeFileSync(join(__dirname, "..", "src", "data", "model-run-summary.json"), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.runs.map((r: { mode: string; correctFlags: number; expectedConflicts: number; falseAlarms: number; costUsd: number }) => ({ mode: r.mode, flags: `${r.correctFlags}/${r.expectedConflicts}`, falseAlarms: r.falseAlarms, cost: r.costUsd }))));
