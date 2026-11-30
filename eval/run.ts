/**
 * Evaluation harness.
 *
 *   npm run eval                                   # fixture provider, all retrieval modes
 *   npm run eval -- --provider anthropic --max-usd 5 [--model claude-sonnet-5-5] [--prompt baseline]
 *                  [--effort low|medium|high] [--mode bm25|curated_all|full_corpus] [--split heldout]
 *   npm run eval -- --snapshot                     # also refresh the public /evaluation snapshot
 *
 * A model run requires --max-usd. The harness estimates the cost of the whole run from the exact
 * prompts first and refuses to start if the estimate exceeds the ceiling. Fixture, OCR and model
 * results are written to separate files and are never mixed.
 *
 * Reads lease text from src/fixtures (known transcripts) and expected results from
 * eval/answer-key.json. Expected outcomes are used only for scoring after the run.
 * Writes eval/results/<stamp>-<provider>.json and .md; --snapshot also updates the public demo
 * snapshot at src/data/eval-snapshot.json.
 */
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIXTURE_VERSION, LEASES } from "../src/fixtures/leases";
import { CORPUS_VERSION } from "../src/lib/law/authorities";
import { RULESET_VERSION } from "../src/lib/law/rules";
import { runReview } from "../src/lib/pipeline";
import { buildLegalContext, buildLeaseContent, createAnthropicProvider, type PromptVariant } from "../src/lib/providers/anthropic";
import { estimateCostUsd, PRICING_CHECKED, preRunEstimateUsd } from "../src/lib/providers/pricing";
import { createFixtureProvider } from "../src/lib/providers/fixture";
import { PROMPT_VERSION } from "../src/lib/providers/schema";
import { MODE_LABEL, normalizeMode, RETRIEVAL_VERSION } from "../src/lib/retrieval";
import type { RetrievalMode, ReviewResult } from "../src/lib/types";
import { aggregate, scoreLease, type KeyLease, type LeaseScore } from "./score";

const args = process.argv.slice(2);
const arg = (k: string, d?: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const providerId = arg("provider", "fixture")!;
const modes: RetrievalMode[] = arg("mode") ? [normalizeMode(arg("mode"))] : ["bm25", "curated_all", "full_corpus"];
const promptVariant = (arg("prompt", "structured") as PromptVariant) === "baseline" ? "baseline" : "structured";
const maxUsd = arg("max-usd") ? Number(arg("max-usd")) : null;
const split = arg("split", "all")!;
const snapshot = args.includes("--snapshot");

const key = JSON.parse(readFileSync(join(__dirname, "answer-key.json"), "utf8")) as { status: string; frozen: boolean; leases: Record<string, KeyLease> };
const commit = (() => {
  try {
    const sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const dirty = execSync("git status --porcelain", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() ? "-dirty" : "";
    return sha + dirty;
  } catch {
    return "unknown";
  }
})();

const model = arg("model", process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5")!;
const effort = arg("effort", process.env.ANTHROPIC_EFFORT || "medium")!;
const provider =
  providerId === "anthropic"
    ? createAnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY, model, effort, prompt: promptVariant })
    : createFixtureProvider();
const runLabel = provider.fixture ? "fixture" : `anthropic-${provider.model}-${promptVariant}`;

const leases = LEASES.filter((l) => split === "all" || l.split === split);

/** Exact prompt sizes for every review in the run, using the same request builder as the pipeline. */
async function estimateRun(): Promise<number | null> {
  let chars = 0;
  let reviews = 0;
  const probe = {
    id: "fixture" as const,
    model: "probe",
    fixture: true,
    async analyze(req: Parameters<typeof provider.analyze>[0]) {
      chars += buildLegalContext(req).length + buildLeaseContent(req).length + 3000;
      reviews++;
      throw new Error("probe");
    },
  };
  for (const mode of modes) for (const l of leases) await runReview(l.pages.map((text, i) => ({ number: i + 1, text })), { provider: probe, mode, maxAttempts: 1 });
  return preRunEstimateUsd(provider.model, chars, reviews);
}

/** Re-render a saved JSON report to Markdown (no model calls). */
function rerender(file: string) {
  const out = JSON.parse(readFileSync(file, "utf8"));
  out.runs = out.runs.map((r: { scores: LeaseScore[] }) => ({ ...r, summary: aggregate(r.scores) }));
  const md = file.replace(/\.json$/, ".md");
  writeFileSync(md, toMarkdown(out) + `\n\n_Re-rendered ${new Date().toISOString()} from the saved JSON (report-format fix; no new model calls)._\n`);
  console.log(`re-rendered ${md}`);
}

async function main() {
  if (arg("rerender")) return rerender(arg("rerender")!);
  if (!provider.fixture) {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set. Model evaluation is pending credentials.");
    if (maxUsd == null || !Number.isFinite(maxUsd)) throw new Error("A model run needs --max-usd <ceiling>.");
    const est = await estimateRun();
    console.log(`Estimated cost for ${modes.length} mode(s) x ${leases.length} leases on ${provider.model}: ${est == null ? "unknown (no price)" : `$${est.toFixed(2)}`} (ceiling $${maxUsd}).`);
    if (est == null || est > maxUsd) throw new Error("Estimated cost exceeds the ceiling (or is unknown). Not starting.");
  }
  const runs: { mode: RetrievalMode; scores: LeaseScore[]; summary: ReturnType<typeof aggregate>; results: Record<string, Pick<ReviewResult, "status" | "scope" | "findings" | "notices" | "validationIssues" | "failure">> }[] = [];
  for (const mode of modes) {
    const scores: LeaseScore[] = [];
    const results: (typeof runs)[number]["results"] = {};
    let spent = 0;
    for (const l of leases) {
      const r = await runReview(l.pages.map((text, i) => ({ number: i + 1, text })), { provider, mode, timeoutMs: 120_000 });
      spent += r.meta.estimatedCostUsd ?? 0;
      if (maxUsd != null && spent > maxUsd) throw new Error(`Stopped: spend estimate $${spent.toFixed(2)} passed the ceiling.`);
      scores.push(scoreLease(l.id, key.leases[l.id], r));
      results[l.id] = { status: r.status, scope: r.scope, findings: r.findings, notices: r.notices, validationIssues: r.validationIssues, failure: r.failure };
    }
    runs.push({ mode, scores, summary: aggregate(scores), results });
  }

  const meta = {
    generatedAt: new Date().toISOString(),
    commit,
    provider: provider.id,
    model: provider.model,
    fixtureMode: provider.fixture,
    effort: provider.fixture ? null : effort,
    promptVariant: provider.fixture ? null : promptVariant,
    promptVersion: provider.fixture ? `none (fixture; schema ${PROMPT_VERSION})` : provider.promptVersion,
    pricingChecked: PRICING_CHECKED,
    rulesetVersion: RULESET_VERSION,
    corpusVersion: CORPUS_VERSION,
    retrievalVersion: RETRIEVAL_VERSION,
    fixtureVersion: FIXTURE_VERSION,
    answerKeyStatus: key.status,
    answerKeyFrozen: key.frozen,
    split,
    leases: leases.map((l) => ({ id: l.id, title: l.title, split: l.split, demo: l.demo })),
  };
  const out = { meta, runs };
  const dir = join(__dirname, "results");
  mkdirSync(dir, { recursive: true });
  const stamp = meta.generatedAt.replace(/[:.]/g, "-");
  const suffix = split === "all" ? runLabel : `${runLabel}-${split}`;
  writeFileSync(join(dir, `${stamp}-${suffix}.json`), JSON.stringify(out, null, 2));
  writeFileSync(join(dir, `${stamp}-${suffix}.md`), toMarkdown(out));
  writeFileSync(join(dir, `latest-${suffix}.json`), JSON.stringify(out, null, 2));
  writeFileSync(join(dir, `latest-${suffix}.md`), toMarkdown(out));
  if (snapshot) writeFileSync(join(__dirname, "..", "src", "data", "eval-snapshot.json"), JSON.stringify(out, null, 2));
  console.log(toMarkdown(out));
}

const pct = (x: number | null) => (x == null ? "n/a" : `${(x * 100).toFixed(0)}%`);

function toMarkdown(o: { meta: Record<string, unknown>; runs: { mode: string; scores: LeaseScore[]; summary: ReturnType<typeof aggregate> }[] }) {
  const m = o.meta as Record<string, string>;
  const lines = [
    `# Evaluation — ${m.fixtureMode ? "FIXTURE MODE (deterministic pattern extraction, no model)" : `MODEL RUN: ${m.provider} / ${m.model} · prompt ${m.promptVariant} · effort ${m.effort}`}`,
    "",
    `Commit \`${m.commit}\` · ${m.rulesetVersion} · prompt ${m.promptVersion} · ${m.corpusVersion} · ${m.retrievalVersion} · ${m.fixtureVersion} · split: ${m.split}`,
    `Answer key: ${m.answerKeyStatus}${m.answerKeyFrozen ? " (frozen)" : " (not frozen)"}`,
    `Generated ${m.generatedAt}`,
    "",
  ];
  for (const r of o.runs) {
    const s = r.summary;
    lines.push(`## Retrieval mode: ${r.mode}`, "", `_${MODE_LABEL[r.mode as RetrievalMode] ?? r.mode}_`, "");
    lines.push(`| Metric | Value |`, `|---|---|`);
    lines.push(`| Correct flags | ${s.correctFlags} / ${s.expectedConflicts} expected conflicts (recall ${pct(s.recall)}) |`);
    lines.push(`| Misses | ${s.misses} |`, `| False alarms | ${s.falseAlarms} (precision ${pct(s.precision)}) |`);
    lines.push(`| Citation accuracy | ${pct(s.citationAccuracy)} |`, `| Clause-level agreement | ${s.agreedItems} / ${s.expectedItems} (${pct(s.clauseAgreement)}) |`);
    lines.push(`| Retrieval recall (required current authority retrieved) | ${s.retrievalRecall == null ? "n/a (all sources supplied in this mode)" : `${pct(s.retrievalRecall)} of ${s.retrievalChecked}`} |`);
    lines.push(`| Abstentions (expected items measured No clear match) | ${s.abstentions} |`, `| Worth researching results | ${s.research} (AI suggestions: ${s.modelSuggestions}) |`);
    lines.push(`| Scope agreement | ${pct(s.scopeAgreement)} |`, `| Failed runs | ${s.failedRuns} |`, `| Latency per lease (mean / max) | ${s.meanElapsedMs} / ${s.maxElapsedMs} ms |`);
    // Per-review cost including prompt-cache writes (1.25x input) and reads (0.1x input).
    const costs = r.scores.map((x) => estimateCostUsd(String(m.model), x.usage));
    const cost = costs.some((c) => c != null) ? costs.reduce<number>((a, c) => a + (c ?? 0), 0) : null;
    const billed = r.scores.filter((x) => x.usage.inputTokens || x.usage.outputTokens).length;
    lines.push(`| Tokens in / out | ${s.inputTokens ?? "n/a"} / ${s.outputTokens ?? "n/a"}${s.cacheWriteTokens ? ` (+ ${s.cacheWriteTokens} cache-write, ${s.cacheReadTokens ?? 0} cache-read)` : ""} |`);
    lines.push(`| Estimated cost (list price incl. cache, checked ${m.pricingChecked}) | ${cost == null ? "n/a" : `$${cost.toFixed(3)} total, $${(cost / (billed || 1)).toFixed(4)} per AI review (${billed} reviews)`} |`, "");
    lines.push(`| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |`, `|---|---|---|---|---|---|---|`);
    for (const x of r.scores)
      lines.push(`| ${x.lease} | ${x.status}${x.failure ? ` (${x.failure})` : ""} | ${x.scopeExpected}/${x.scopeMeasured} | ${x.agreed}/${x.expectedItems} | ${x.correctFlags}/${x.expectedConflicts} | ${x.misses.length} | ${x.falseAlarms.length} |`);
    const disc = r.scores.flatMap((x) => [
      ...x.discrepancies.map((d) => `- ${x.lease} clause ${d.clause} ${d.rule}: expected ${d.expected}, measured ${d.measured}`),
      ...x.falseAlarms.map((f) => `- ${x.lease} clause ${f.clause} ${f.rule}: false alarm`),
      ...x.retrievalMisses.map((f) => `- ${x.lease} clause ${f.clause} ${f.rule}: retrieval miss (${f.authority} not retrieved)`),
    ]);
    lines.push("", "### Discrepancies", "", ...(disc.length ? disc : ["None."]), "");
  }
  lines.push("_Small synthetic benchmark. These numbers do not measure real-world legal accuracy._");
  return lines.join("\n");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : "eval failed");
  process.exit(1);
});
