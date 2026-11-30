"use client";
import { useState } from "react";
import { pageRanges, parsePageRanges } from "@/lib/approval";

/** Mirror of the server's Estimate (only the fields the UI reads). */
export interface EstimateView {
  provider: string;
  model: string;
  fixture: boolean;
  sendsToAnthropic: boolean;
  pricingVersion: string;
  pages: number[];
  totalPages: number;
  clauses: number;
  stopsBeforeAi: boolean;
  inputTokensUpper: number;
  expected: { inputTokens: number; outputTokens: number; usd: number };
  maxBudgetUsd: number;
  capUsd: number;
  maxOutputTokens: number;
  attempts: number;
  fits: boolean;
  reason?: string;
  approval: { digest: string };
}
export interface Suggestion {
  label: string;
  pageNumbers: number[];
  maxBudgetUsd: number;
}
export type EstimateState =
  | { status: "idle" }
  | { status: "loading"; key: string }
  | { status: "ready"; key: string; estimate: EstimateView; suggestions: Suggestion[] }
  | { status: "error"; key: string; message: string };

export interface SelectablePage {
  number: number;
  text: string;
}

const FIRST_N = 10;
const usd = (x: number) => (x < 0.01 && x > 0 ? `US$${x.toFixed(4)}` : `US$${x.toFixed(3)}`);
const excerpt = (t: string) => {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > 110 ? `${s.slice(0, 110)}…` : s;
};

/**
 * Which pages to review. Pages with no text are listed but can't be selected; nothing is dropped
 * silently, and the selection is shown before approval.
 */
export function PageSelector({ pages, selected, onChange, disabled }: { pages: SelectablePage[]; selected: number[]; onChange: (n: number[]) => void; disabled?: boolean }) {
  const eligible = pages.filter((p) => p.text.trim().length > 0).map((p) => p.number);
  const empty = pages.filter((p) => !p.text.trim()).map((p) => p.number);
  const firstN = eligible.slice(0, FIRST_N);
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  const mode = same(selected, eligible) ? "all" : eligible.length > FIRST_N && same(selected, firstN) ? "first" : "custom";
  const [custom, setCustom] = useState(mode === "custom");
  const [rangeText, setRangeText] = useState(pageRanges(selected));
  const [rangeError, setRangeError] = useState("");
  // Keep the range box in step with selection changes made elsewhere (adjusted during render).
  const [seen, setSeen] = useState(selected);
  if (seen !== selected) {
    setSeen(selected);
    setRangeText(pageRanges(selected));
  }
  const shown = custom ? "custom" : mode;

  const applyRange = () => {
    const parsed = parsePageRanges(rangeText.replace(/–/g, "-"), pages.length);
    const ok = parsed?.filter((n) => eligible.includes(n)) ?? null;
    if (!ok || !ok.length) {
      setRangeError(`Enter pages between 1 and ${pages.length}, such as "1-3, 5".`);
      return;
    }
    setRangeError("");
    onChange(ok);
  };
  const toggle = (n: number, yes: boolean) => {
    setCustom(true);
    const next = yes ? [...new Set([...selected, n])].sort((a, b) => a - b) : selected.filter((x) => x !== n);
    if (next.length) onChange(next);
  };

  return (
    <fieldset className="card pad page-select" id="page-select" data-testid="page-select" disabled={disabled}>
      <legend className="sr-only">Pages to review</legend>
      <h3>Pages to review</h3>
      <p className="small muted">
        {pages.length} page{pages.length === 1 ? "" : "s"} in this document · {selected.length} selected ({pageRanges(selected)})
      </p>
      <div className="choice-row" role="radiogroup" aria-label="Page selection">
        <label className="check">
          <input type="radio" name="pagesel" checked={shown === "all"} onChange={() => (setCustom(false), onChange(eligible))} data-testid="sel-all" />
          <span>All {eligible.length === pages.length ? "" : "readable "}pages ({eligible.length})</span>
        </label>
        {eligible.length > FIRST_N && (
          <label className="check">
            <input type="radio" name="pagesel" checked={shown === "first"} onChange={() => (setCustom(false), onChange(firstN))} data-testid="sel-first10" />
            <span>First {FIRST_N} pages ({pageRanges(firstN)})</span>
          </label>
        )}
        <label className="check">
          <input type="radio" name="pagesel" checked={shown === "custom"} onChange={() => setCustom(true)} data-testid="sel-custom" />
          <span>Choose pages</span>
        </label>
      </div>
      {shown === "custom" && (
        <div className="range-row">
          <label htmlFor="page-range" className="small">
            Pages or ranges
          </label>
          <input
            id="page-range"
            type="text"
            className="input"
            value={rangeText}
            onChange={(e) => setRangeText(e.target.value)}
            onBlur={applyRange}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), applyRange())}
            aria-describedby="page-range-help"
            data-testid="page-range"
          />
          <button type="button" className="btn btn-sm" onClick={applyRange} data-testid="page-range-apply">
            Apply
          </button>
          <p id="page-range-help" className="small muted">
            For example 1-3, 5. Pages stay in their original order and keep their page numbers.
          </p>
          {rangeError && (
            <p className="small field-error" role="alert">
              {rangeError}
            </p>
          )}
        </div>
      )}
      <details className="page-excerpts" open={pages.length <= 12}>
        <summary className="small">Page excerpts</summary>
        <ol className="excerpt-list">
          {pages.map((p) => {
            const isEmpty = !p.text.trim();
            return (
              <li key={p.number} data-testid={`excerpt-${p.number}`}>
                <label className="check">
                  <input type="checkbox" checked={selected.includes(p.number)} disabled={isEmpty} onChange={(e) => toggle(p.number, e.target.checked)} aria-label={`Include page ${p.number}`} />
                  <span>
                    <strong>Page {p.number}</strong>{" "}
                    {isEmpty ? <em className="muted">No text. This page won&apos;t be reviewed.</em> : <span className="muted">{excerpt(p.text)}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ol>
      </details>
      {empty.length > 0 && (
        <p className="small notice-scope" data-testid="empty-pages">
          {empty.length === 1 ? "Page" : "Pages"} {pageRanges(empty)} {empty.length === 1 ? "has" : "have"} no text and won&apos;t be reviewed.
        </p>
      )}
      {selected.length < pages.length && (
        <p className="small notice-scope" data-testid="missing-context-hint">
          Pages you leave out can hold schedules, definitions or clauses that the selected pages refer to. When a selected clause depends on something that
          isn&apos;t included, Lease Check shows no conclusion for it and says what is missing.
        </p>
      )}
    </fieldset>
  );
}

/** Cost and disclosure for the current selection, from the server's estimate of the real request. */
export function EstimatePanel({ state, onPick }: { state: EstimateState; onPick: (pages: number[]) => void }) {
  if (state.status === "idle") return null;
  return (
    <section className="card pad estimate" aria-labelledby="est-h" data-testid="estimate" data-state={state.status}>
      <h3 id="est-h">Cost and what is sent</h3>
      <div aria-live="polite">
        {state.status === "loading" && <p className="small muted">Estimating for the selected pages… (no analysis runs and nothing is spent)</p>}
        {state.status === "error" && (
          <p className="small field-error" role="alert" data-testid="estimate-error">
            {state.message}
          </p>
        )}
        {state.status === "ready" && <EstimateBody e={state.estimate} suggestions={state.suggestions} onPick={onPick} />}
      </div>
    </section>
  );
}

function EstimateBody({ e, suggestions, onPick }: { e: EstimateView; suggestions: Suggestion[]; onPick: (pages: number[]) => void }) {
  const pagesLine = `${pageRanges(e.pages)} of ${e.totalPages}`;
  if (e.fixture)
    return (
      <p className="small" data-testid="estimate-free">
        <strong>No cost.</strong> Fixture mode runs fixed wording patterns on this server for pages {pagesLine}. Nothing is sent to an AI provider.
      </p>
    );
  if (e.stopsBeforeAi)
    return (
      <p className="small" data-testid="estimate-free">
        <strong>No AI call expected.</strong> The location and scope check stops this document before analysis, so nothing is sent and nothing is spent.
      </p>
    );
  return (
    <>
      {!e.fits && (
        <div className="banner banner-danger" role="alert" data-testid="over-limit">
          <strong>Over the per-review limit.</strong> {e.reason} Nothing was sent and no review was used. Choose fewer pages. Pages are never cut off silently.
          {suggestions.length > 0 && (
            <div className="row suggestions">
              {suggestions.map((s) => (
                <button key={s.label} type="button" className="btn btn-sm" onClick={() => onPick(s.pageNumbers)} data-testid="suggestion">
                  Review {s.label.replace(/^./, (c) => c.toLowerCase())}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <dl className="estimate-grid" data-testid="estimate-paid">
        <dt>Pages</dt>
        <dd>{pagesLine}</dd>
        <dt>Model</dt>
        <dd>
          <span className="mono">{e.model}</span> (Anthropic)
        </dd>
        <dt>Expected cost</dt>
        <dd data-testid="estimate-expected">about {usd(e.expected.usd)}</dd>
        <dt>Maximum cost</dt>
        <dd data-testid="estimate-max">
          {usd(e.maxBudgetUsd)} <span className="muted small">(limit {usd(e.capUsd)} per review)</span>
        </dd>
        <dt>Attempts</dt>
        <dd>
          {e.attempts} {e.attempts === 1 ? "(no automatic retry)" : "at most"}
        </dd>
        <dt>Prices</dt>
        <dd>list prices checked {e.pricingVersion}</dd>
      </dl>
      <p className="small">
        <strong>Sent to Anthropic:</strong> the text of page{e.pages.length === 1 ? "" : "s"} {pageRanges(e.pages)}, with legal excerpts and instructions. Never photos or files. The maximum
        assumes the largest possible request ({e.inputTokensUpper.toLocaleString()} input tokens) and the full answer allowance ({e.maxOutputTokens.toLocaleString()}{" "}
        output tokens); the expected figure is typical of measured runs.
      </p>
    </>
  );
}
