import type { Metadata } from "next";
import snapshot from "@/data/eval-snapshot.json";
import modelRun from "@/data/model-run-summary.json";
import answerKey from "../../../eval/answer-key.json";
import { LEASE_BY_ID } from "@/fixtures/leases";
import { LABEL_TEXT, type Finding, type Label } from "@/lib/types";
import { LabelBadge } from "@/components/results/LabelBadge";
import { REPO_URL } from "@/lib/site";

export const metadata: Metadata = { title: "Evaluation" };

type Snap = {
  meta: Record<string, string | boolean> & { leases: { id: string; title: string; split: string; demo: boolean }[] };
  runs: { mode: string; summary: Record<string, number | null>; scores: { lease: string; agreed: number; expectedItems: number; correctFlags: number; expectedConflicts: number; falseAlarms: unknown[]; misses: unknown[]; status: string; scopeMeasured: string; scopeExpected: string }[]; results: Record<string, { status: string; scope: { status: string; reasons: string[] }; findings: Finding[] }> }[];
};
type Key = { status: string; frozen: boolean; leases: Record<string, { expectedScope: string; items: { clause: string; rule: string; label: Label; source: string; rationale: string }[] }> };

const pct = (x: number | null | undefined) => (x == null ? "n/a" : `${Math.round(x * 100)}%`);

const MODE_SHORT: Record<string, string> = { bm25: "BM25 retrieval", curated_all: "All curated sections (subset)", full_corpus: "Full verified corpus" };

export default function EvaluationPage() {
  const snap = snapshot as unknown as Snap;
  const key = answerKey as unknown as Key;
  if (!snap?.runs?.length) return <p>No evaluation snapshot has been generated yet. Run <code>npm run eval:snapshot</code>.</p>;
  const m = snap.meta;
  const section = snap.runs.find((r) => r.mode === "bm25") ?? snap.runs[0];
  const showcase = ["L01", "L02", "L03", "L04", "L05", "L09"];
  const commit = String(m.commit);
  const commitUrl = REPO_URL && !commit.endsWith("-dirty") && commit !== "unknown" ? `${REPO_URL}/commit/${commit}` : null;

  return (
    <div className="stack">
      <header>
        <h1>Evaluation walkthrough</h1>
        <p className="lede">
          Expected results, written by hand before tuning, side by side with what the app measured on the same synthetic leases. Everything on this page is
          synthetic.
        </p>
      </header>
      <div className={`banner ${m.fixtureMode ? "banner-fixture" : ""}`} data-testid="eval-mode">
        <p>
          <strong>{m.fixtureMode ? "Fixture-mode run: deterministic pattern matching, no AI model." : `Model run: ${m.provider} / ${m.model}.`}</strong>{" "}
          {m.fixtureMode &&
            "The patterns and the fixtures were written by the same developer, so near-perfect agreement here mostly shows the pipeline is wired correctly, not that it generalizes. The AI model run is reported separately below."}
        </p>
        <p className="small">
          Tested commit{" "}
          {commitUrl ? <a href={commitUrl} className="mono">{commit}</a> : <span className="mono">{commit}</span>} · rule set <span className="mono">{String(m.rulesetVersion)}</span> · prompt{" "}
          <span className="mono">{String(m.promptVersion)}</span> · corpus <span className="mono">{String(m.corpusVersion)}</span> · retrieval{" "}
          <span className="mono">{String(m.retrievalVersion)}</span> · fixtures <span className="mono">{String(m.fixtureVersion)}</span> · generated {String(m.generatedAt).slice(0, 16).replace("T", " ")} UTC
        </p>
        <p className="small">
          Answer key: <span className="status-pending">{key.status}</span>
          {key.frozen ? " · frozen" : " · not yet frozen"}
        </p>
      </div>

      <section className="card pad stack" aria-labelledby="ai-h" data-testid="model-run">
        <h2 id="ai-h">AI model run (reported separately; pre-fix)</h2>
        <p className="small">
          <strong>{modelRun.model}</strong> · prompt <span className="mono">{modelRun.promptVersion}</span> · effort {modelRun.effort} · tested commit{" "}
          <span className="mono">{modelRun.commit}</span> · {modelRun.rulesetVersion} · {modelRun.corpusVersion} · {modelRun.fixtureVersion} · run{" "}
          {String(modelRun.generatedAt).slice(0, 16).replace("T", " ")} UTC. Same 12 synthetic leases, answer key and scoring as the fixture run. Answer key not frozen. Measured before the provision-level grounding fix (retrieval v3, section-level grounding); not re-run since.
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th scope="col">Run</th><th scope="col">Expected conflicts found</th><th scope="col">False alarms</th><th scope="col">Clause agreement</th><th scope="col">Failed runs</th><th scope="col">Latency (mean / max)</th><th scope="col">Est. cost (list price)</th></tr>
            </thead>
            <tbody>
              {modelRun.runs.map((r) => (
                <tr key={r.mode}>
                  <td>AI, {MODE_SHORT[r.mode] ?? r.mode}</td>
                  <td>{r.correctFlags} / {r.expectedConflicts}</td>
                  <td>{r.falseAlarms}</td>
                  <td>{r.agreed} / {r.expectedItems}</td>
                  <td>{r.failedRuns}</td>
                  <td>{(r.meanLatencyMs / 1000).toFixed(1)} s / {(r.maxLatencyMs / 1000).toFixed(1)} s</td>
                  <td>${r.costUsd.toFixed(2)} for {r.aiReviews} reviews (${(r.costUsd / (r.aiReviews || 1)).toFixed(3)} each)</td>
                </tr>
              ))}
              <tr className="muted">
                <td>Fixture, BM25 retrieval</td>
                <td>{section.summary.correctFlags} / {section.summary.expectedConflicts}</td>
                <td>{section.summary.falseAlarms}</td>
                <td>{section.summary.agreedItems} / {section.summary.expectedItems}</td>
                <td>{section.summary.failedRuns}</td>
                <td>under 0.1 s</td>
                <td>$0</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="small">
          {modelRun.runs.flatMap((r) => r.discrepancies).map((d) => <li key={d}>{d}</li>)}
        </ul>
        <p className="small muted">
          Not yet run with a model: the full-corpus and curated-section retrieval modes, the baseline prompt, other models, and the paired identity-cue test.
          Small synthetic benchmark: these numbers do not measure real-world legal accuracy.
        </p>
      </section>

      <section className="stack" aria-labelledby="m-h">
        <h2 id="m-h">Measured results by retrieval mode</h2>
        <div className="table-wrap card">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                {snap.runs.map((r) => <th key={r.mode}>{MODE_SHORT[r.mode] ?? r.mode}</th>)}
              </tr>
            </thead>
            <tbody>
              {[
                ["Correct flags", (s: Record<string, number | null>) => `${s.correctFlags} / ${s.expectedConflicts}`],
                ["Misses", (s: Record<string, number | null>) => String(s.misses)],
                ["False alarms", (s: Record<string, number | null>) => String(s.falseAlarms)],
                ["Citation accuracy", (s: Record<string, number | null>) => pct(s.citationAccuracy)],
                ["Clause-level agreement", (s: Record<string, number | null>) => `${s.agreedItems} / ${s.expectedItems} (${pct(s.clauseAgreement)})`],
                ["Scope agreement", (s: Record<string, number | null>) => pct(s.scopeAgreement)],
                ["Failed runs", (s: Record<string, number | null>) => String(s.failedRuns)],
                ["Elapsed, all leases", (s: Record<string, number | null>) => `${s.totalElapsedMs} ms`],
                ["Tokens in / out", (s: Record<string, number | null>) => `${s.inputTokens ?? "n/a"} / ${s.outputTokens ?? "n/a"}`],
              ].map(([label, f]) => (
                <tr key={label as string}>
                  <td>{label as string}</td>
                  {snap.runs.map((r) => <td key={r.mode}>{(f as (s: Record<string, number | null>) => string)(r.summary)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="small">
          <summary>Metric definitions</summary>
          <ul>
            <li><strong>Correct flag:</strong> the key expects “Potential conflict” for a lease, clause and rule, and the app measured the same.</li>
            <li><strong>Miss:</strong> an expected potential conflict that the app labeled differently or didn&apos;t report.</li>
            <li><strong>False alarm:</strong> a measured potential conflict that the key doesn&apos;t expect for that clause and rule.</li>
            <li><strong>Citation accuracy:</strong> share of measured potential conflicts whose citations all resolve to verified sections, include the rule&apos;s primary authority, and match the expected rule.</li>
            <li><strong>Clause-level agreement:</strong> share of all key entries (any label) where the measured label equals the expected label.</li>
          </ul>
        </details>
      </section>

      <section className="stack" aria-labelledby="w-h">
        <h2 id="w-h">Expected vs. measured: clean, demo and uncertainty leases</h2>
        <p className="muted small">Section-retrieval run. Each row is one entry from the answer key.</p>
        {showcase.map((id) => {
          const lease = LEASE_BY_ID[id];
          const k = key.leases[id];
          const res = section.results[id];
          const score = section.scores.find((s) => s.lease === id);
          if (!lease || !k || !res) return null;
          return (
            <details key={id} className="card pad" open={id === "L01" || id === "L02"} data-testid={`eval-${id}`}>
              <summary>
                <strong>{id}: {lease.title}</strong>{" "}
                <span className="small muted">
                  · agreement {score?.agreed}/{score?.expectedItems} · flags {score?.correctFlags}/{score?.expectedConflicts} · false alarms {score?.falseAlarms.length}
                  {lease.split === "heldout" ? " · held out from tuning" : ""}
                </span>
              </summary>
              <p className="small muted">{lease.summary} Scope expected {k.expectedScope}, measured {res.scope.status}.</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Clause</th><th>Rule</th><th>Expected</th><th>Measured</th><th>Match</th></tr>
                  </thead>
                  <tbody>
                    {k.items.map((it) => {
                      const f = res.findings.find((x) => x.clauseRef === it.clause && x.ruleId === it.rule);
                      const ok = f?.label === it.label;
                      return (
                        <tr key={it.clause + it.rule}>
                          <td>{it.clause}</td>
                          <td><span className="mono">{it.rule}</span><br /><span className="small muted">{it.source}</span></td>
                          <td><LabelBadge label={it.label} /></td>
                          <td>{f ? <LabelBadge label={f.label} /> : <span className="muted">not reported</span>}</td>
                          <td className={ok ? "agree-yes" : "agree-no"}>{ok ? "Yes" : "No"}</td>
                        </tr>
                      );
                    })}
                    {res.findings
                      .filter((f) => f.label === "potential_conflict" && !k.items.some((it) => it.clause === f.clauseRef && it.rule === f.ruleId))
                      .map((f) => (
                        <tr key={f.id}>
                          <td>{f.clauseRef}</td><td className="mono">{f.ruleId}</td><td className="muted">not expected</td><td><LabelBadge label={f.label} /></td><td className="agree-no">False alarm</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {id === "L01" && (
                <p className="small"><strong>Clean lease:</strong> {res.findings.filter((f) => f.label === "potential_conflict").length} false positives. The app reports “No potential conflicts surfaced in the checks completed” and lists the completed, inconclusive and uncovered checks.</p>
              )}
              {id === "L09" && <p className="small"><strong>Uncertainty example:</strong> {res.scope.reasons.join(" ")} The 2-hour entry clause would otherwise be a potential conflict, so it is shown as {LABEL_TEXT.no_clear_match}.</p>}
            </details>
          );
        })}
      </section>

      <section className="card pad small">
        <h2>Limits of this evaluation</h2>
        <ul>
          <li>Ten short synthetic leases cannot measure real-world legal accuracy. Real leases are longer and messier and use more varied wording.</li>
          <li>The answer key was drafted by the developer and is pending review by the project owner. It has not been reviewed by a lawyer.</li>
          <li>OCR is evaluated separately from analysis (see the repository&apos;s evidence index), so OCR errors aren&apos;t counted as analysis errors.</li>
          <li>Results are never edited by hand. This page renders the saved output of <code>npm run eval:snapshot</code>.</li>
        </ul>
      </section>
    </div>
  );
}
