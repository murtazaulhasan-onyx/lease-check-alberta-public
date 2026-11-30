"use client";
import { useMemo, useState, type RefObject } from "react";
import { partialDisclosure } from "@/lib/approval";
import { CATEGORY_TEXT, type Category, type Finding, type Label, type ReviewResult } from "@/lib/types";
import { HelpLinks, LawPanel } from "./SourcePanel";
import { LabelBadge, SCOPE_SENTENCE } from "./LabelBadge";
import { LeaseViewer } from "./LeaseViewer";
import { LetterBuilder } from "./LetterBuilder";
import { Coverage } from "./Coverage";

/** Result sections in reading order: what needs attention first. */
const SECTIONS: { label: Label; title: string; help: string; open: boolean }[] = [
  { label: "potential_conflict", title: "Needs attention", help: "A verified rule check found a term that may conflict with Alberta law.", open: true },
  { label: "research_lead", title: "Worth researching", help: "Current law is relevant, but applying it needs interpretation or facts this tool can't check.", open: true },
  { label: "no_clear_match", title: "Couldn't check", help: "Facts, sources or a clear reading were missing, so no conclusion is shown.", open: true },
  { label: "no_issue_found", title: "Checked, no issue found in this check", help: "Each item shows the exact condition that was checked. Other issues may exist.", open: false },
];

export function Results({
  result, title, onReset, onEdit, onRetry, onFixtureBackup, headingRef,
}: {
  result: ReviewResult;
  title: string;
  onReset: () => void;
  onEdit: () => void;
  onRetry?: () => void;
  onFixtureBackup?: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [letterIds, setLetterIds] = useState<string[]>([]);
  const byLabel = useMemo(() => Object.fromEntries(SECTIONS.map((s) => [s.label, result.findings.filter((f) => f.label === s.label)])) as Record<Label, Finding[]>, [result]);
  const selected = result.findings.find((f) => f.id === selectedId) ?? null;
  const m = result.meta;
  const toggleLetter = (id: string, yes: boolean) => setLetterIds((ids) => (yes ? [...new Set([...ids, id])] : ids.filter((x) => x !== id)));

  const header = (
    <div className="results-head">
      <div>
        <p className="kicker">Results</p>
        <h2 ref={headingRef} tabIndex={-1} data-testid="results-heading">{title}</h2>
        <ModeLine result={result} />
      </div>
      <div className="row">
        <button className="btn btn-sm" onClick={onEdit}>Edit input</button>
        <button className="btn btn-sm" onClick={onReset} data-testid="reset">Start over</button>
      </div>
    </div>
  );

  if (result.status === "failed")
    return (
      <div className="stack">
        {header}
        <div className="card pad state-failed" role="alert" data-testid="state-failed">
          <h3>{m.fixtureMode ? "The review didn't finish" : "The AI analysis failed"}</h3>
          <p>
            <strong>{failureTitle(result.failure?.code)}</strong> {result.failure?.message}
          </p>
          <p>No results are shown, because an incomplete analysis could be misleading. Nothing was saved.</p>
          <div className="row">
            {onRetry && <button className="btn btn-primary" onClick={onRetry} data-testid="retry">Try again</button>}
            {!m.fixtureMode && onFixtureBackup && (
              <button className="btn" onClick={onFixtureBackup} data-testid="fixture-backup">
                Use the offline fixture backup instead
              </button>
            )}
          </div>
          {!m.fixtureMode && (
            <p className="small muted">
              The offline backup uses fixed wording patterns, not AI. Its results will be labelled as your choice of fixture output.
            </p>
          )}
          <HelpLinks compact />
        </div>
        <RunDetails result={result} />
      </div>
    );

  if (result.status === "out_of_scope")
    return (
      <div className="stack">
        {header}
        <div className="card pad state-scope" data-testid="state-out-of-scope">
          <h3>This document is outside what Lease Check covers</h3>
          <ul>{result.scope.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <p>Lease Check only covers English-language Alberta residential tenancies under the Residential Tenancies Act. No checks were run and nothing was sent for analysis.</p>
          <HelpLinks />
        </div>
        <RunDetails result={result} />
      </div>
    );

  const n = (l: Label) => byLabel[l].length;
  const partial = partialDisclosure(m.pages);
  return (
    <div className="stack">
      {header}
      {partial && (
        <div className="banner banner-partial" role="note" data-testid="partial-disclosure">
          <strong>Partial review.</strong> {partial} The results below cover only the reviewed pages, not the whole lease.
        </div>
      )}

      <section className="card pad summary" data-testid="summary" aria-label="Summary">
        {n("potential_conflict") === 0 ? (
          <p className="summary-line" data-testid="zero-flags">
            <strong>No potential conflicts surfaced in the checks completed.</strong> {SCOPE_SENTENCE}
          </p>
        ) : (
          <p className="summary-line">
            <strong>
              {n("potential_conflict")} term{n("potential_conflict") === 1 ? "" : "s"} may conflict with Alberta law.
            </strong>{" "}
            Open a result to see your lease wording next to the law it was checked against. {SCOPE_SENTENCE}
          </p>
        )}
        <ul className="jump-list" aria-label="Jump to a section">
          {SECTIONS.map((s) => (
            <li key={s.label}>
              <a href={`#sec-${s.label}`} data-testid={`count-${s.label}`} className={`jump jump-${s.label}`}>
                <LabelBadgeIcon label={s.label} /> {s.title}: <strong>{n(s.label)}</strong>
              </a>
            </li>
          ))}
        </ul>
        {result.scope.status === "uncertain" && (
          <div className="notice-scope" data-testid="scope-uncertain">
            <strong>Applicability uncertain.</strong> {result.scope.reasons.join(" ")} Because of this, no result is labelled as a conflict or as no issue.
          </div>
        )}
        {result.notices.filter((x) => !partial || !x.startsWith(partial)).map((x) => (
          <p key={x} className="notice-scope small" data-testid="notice">{x}</p>
        ))}
      </section>

      <div className="results-grid">
        <div className="findings">
          {SECTIONS.map((s) => (
            <ResultSection
              key={s.label}
              section={s}
              findings={byLabel[s.label]}
              result={result}
              selectedId={selectedId}
              onSelect={(id) => setSelectedId(id === selectedId ? null : id)}
              letterIds={letterIds}
              onLetter={toggleLetter}
            />
          ))}
        </div>
        <aside className="viewer-col" aria-label="Lease text">
          <div className="viewer-sticky card">
            <div className="viewer-head small">
              <strong>Your confirmed lease text</strong>
              <span className="muted">{selected ? ` · clause ${selected.clauseRef}` : " · open a result to highlight its wording"}</span>
            </div>
            <LeaseViewer clauses={result.clauses} selected={selected} pages={m.pages} />
          </div>
        </aside>
      </div>

      <Coverage result={result} onSelect={(id) => setSelectedId(id)} />
      <LetterBuilder findings={result.findings} selectedIds={letterIds} onToggle={toggleLetter} pages={m.pages} />
      {letterIds.length > 0 && (
        <div className="letter-bar" role="region" aria-label="Letter">
          <span>
            {letterIds.length} result{letterIds.length === 1 ? "" : "s"} selected for a letter
          </span>
          <a className="btn btn-primary btn-sm" href="#letter-h" data-testid="go-letter">Draft the letter</a>
        </div>
      )}
      <RunDetails result={result} />
    </div>
  );
}

function LabelBadgeIcon({ label }: { label: Label }) {
  return <span className={`dot dot-${label}`} aria-hidden />;
}

function ResultSection({
  section, findings, result, selectedId, onSelect, letterIds, onLetter,
}: {
  section: (typeof SECTIONS)[number];
  findings: Finding[];
  result: ReviewResult;
  selectedId: string | null;
  onSelect: (id: string) => void;
  letterIds: string[];
  onLetter: (id: string, yes: boolean) => void;
}) {
  const groups = useMemo(() => {
    const g = new Map<Category, Finding[]>();
    for (const f of findings) g.set(f.category, [...(g.get(f.category) ?? []), f]);
    return [...g.entries()];
  }, [findings]);
  const hasSelected = findings.some((f) => f.id === selectedId);
  const body = (
    <>
      <p className="small muted section-help">{section.help}</p>
      {findings.length === 0 && <p className="small muted">None in this review.</p>}
      {groups.map(([cat, fs]) => (
        <div key={cat} className="issue-group">
          <h4 className="issue-title">{CATEGORY_TEXT[cat]}</h4>
          <ul role="list" className="finding-list">
            {fs.map((f) => (
              <FindingCard
                key={f.id}
                f={f}
                selected={f.id === selectedId}
                onSelect={() => onSelect(f.id)}
                inLetter={letterIds.includes(f.id)}
                onLetter={(yes) => onLetter(f.id, yes)}
                clauseText={result.clauses.find((c) => c.id === f.clauseId)?.text ?? ""}
              />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
  return (
    <section id={`sec-${section.label}`} className={`result-section sec-${section.label}`} aria-labelledby={`h-${section.label}`} data-testid={`section-${section.label}`}>
      {section.open ? (
        <>
          <h3 id={`h-${section.label}`} className="section-title">
            {section.title} <span className="count-inline">{findings.length}</span>
          </h3>
          {body}
        </>
      ) : (
        <details open={hasSelected || undefined}>
          <summary>
            <h3 id={`h-${section.label}`} className="section-title">
              {section.title} <span className="count-inline">{findings.length}</span>
            </h3>
          </summary>
          {body}
        </details>
      )}
    </section>
  );
}

function FindingCard({ f, selected, onSelect, inLetter, onLetter, clauseText }: { f: Finding; selected: boolean; onSelect: () => void; inLetter: boolean; onLetter: (y: boolean) => void; clauseText: string }) {
  const detailId = `detail-${f.id.replace(/[^a-z0-9]/gi, "-")}`;
  return (
    <li className={`finding card ${selected ? "is-selected" : ""}`} data-label={f.label} data-testid="finding" data-rule={f.ruleId} data-clause={f.clauseRef} data-origin={f.origin}>
      <button className="finding-head" aria-expanded={selected} aria-controls={detailId} onClick={onSelect}>
        <span className="finding-top">
          <LabelBadge label={f.label} />
          {f.origin === "model_suggestion" && <span className="pill pill-ai">AI suggestion · not validated</span>}
          <span className="small muted">
            {f.clauseRef.startsWith("¶") ? f.clauseRef : `Clause ${f.clauseRef}`} · page {f.page}
          </span>
        </span>
        <span className="finding-title">{f.ruleTitle}</span>
        <span className="finding-why small">{f.explanation}</span>
      </button>
      {selected && (
        <div id={detailId} className="finding-detail fade-in">
          <div className="evidence-grid">
            <section className="lease-panel" aria-label="From your lease">
              <h5 className="panel-kicker">From your lease</h5>
              {f.evidence.map((e, i) => (
                <blockquote key={i} className="evidence">{e.quote}</blockquote>
              ))}
              {f.evidence.length === 0 && <p className="small">{clauseText}</p>}
            </section>
            <LawPanel finding={f} />
          </div>
          <section className="condition" aria-label="What was checked">
            <h5 className="panel-kicker">{f.origin === "model_suggestion" ? "What the AI suggested" : "Condition checked"}</h5>
            {f.origin === "model_suggestion" ? (
              <p className="small">
                {f.modelRationale ? <>&ldquo;{f.modelRationale}&rdquo; </> : null}
                <span className="muted">This is the model&apos;s reading. The app could not confirm it with a rule check, so treat it as a question to research, not a finding.</span>
              </p>
            ) : (
              <p className="small">{f.conditionAssessed}</p>
            )}
            {f.label === "no_issue_found" && <p className="small muted">{SCOPE_SENTENCE}</p>}
          </section>
          {(f.label === "no_clear_match" || f.label === "research_lead") && (
            <section className="missing-panel">
              <h5 className="panel-kicker">{f.label === "research_lead" ? "What would settle it" : "Why there's no clear result"}</h5>
              {f.missing.length > 0 ? (
                <ul className="small missing-list">{f.missing.map((x) => <li key={x}>{x}</li>)}</ul>
              ) : (
                <p className="small">{f.explanation}</p>
              )}
              <HelpLinks compact />
            </section>
          )}
          {f.validationNotes.length > 0 && (
            <ul className="small muted validation-notes">
              {f.validationNotes.map((x) => <li key={x}>{x}</li>)}
            </ul>
          )}
          {f.label === "potential_conflict" && (
            <label className="check">
              <input type="checkbox" checked={inLetter} onChange={(e) => onLetter(e.target.checked)} data-testid="add-to-letter" />
              <span>Include in a letter to the landlord</span>
            </label>
          )}
        </div>
      )}
    </li>
  );
}

/** One quiet line that says exactly how this result was produced. */
function ModeLine({ result }: { result: ReviewResult }) {
  const m = result.meta;
  if (m.providerChoice === "fixture_backup")
    return (
      <p className="mode-line mode-backup small" data-testid="fixture-result-label">
        <strong>Offline fixture backup</strong> — you chose this after the AI analysis failed. Pattern matching, not AI.
      </p>
    );
  if (m.fixtureMode)
    return (
      <p className="mode-line mode-fixture small" data-testid="fixture-result-label">
        <strong>Fixture mode</strong> — fixed wording patterns ({m.model}), not an AI model.
      </p>
    );
  if (result.status === "failed")
    return (
      <p className="mode-line mode-live small" data-testid="live-result-label">
        <strong>AI-assisted mode</strong> — the AI step ({m.model}) did not complete, so nothing was checked.
      </p>
    );
  return (
    <p className="mode-line mode-live small" data-testid="live-result-label">
      <strong>AI-assisted</strong> — {m.model} extracted facts from your lease; the app checked each result against the cited legal sources.
    </p>
  );
}

function failureTitle(code?: string) {
  return (
    ({
      provider_unavailable: "The AI service isn't available.",
      provider_timeout: "The AI service took too long.",
      malformed_output: "The AI returned something unusable.",
      provider_error: "The AI service returned an error.",
    } as Record<string, string>)[code ?? ""] ?? "The analysis failed."
  );
}

function RunDetails({ result }: { result: ReviewResult }) {
  const m = result.meta;
  return (
    <details className="meta small muted" data-testid="run-details">
      <summary>Run details</summary>
      <p>
        {m.fixtureMode ? (m.providerChoice === "fixture_backup" ? "Fixture backup (user's choice)" : "Fixture mode") : `Provider ${m.provider}`} · model {m.model} · {m.rulesetVersion} · prompt {m.promptVersion} ·{" "}
        {m.corpusVersion} · retrieval {m.retrievalMode} ({m.retrievalVersion}) · {m.elapsedMs} ms · attempts {m.attempts}
        {m.usage.inputTokens ? ` · tokens ${m.usage.inputTokens} in / ${m.usage.outputTokens} out` : ""}
        {m.estimatedCostUsd != null ? ` · est. $${m.estimatedCostUsd.toFixed(4)} at list price` : ""}
      </p>
      {result.validationIssues.length > 0 && (
        <>
          <p>Validation removed or downgraded {result.validationIssues.length} item(s):</p>
          <ul>{result.validationIssues.map((v, i) => <li key={i}>{v.kind}: {v.detail}</li>)}</ul>
        </>
      )}
    </details>
  );
}
