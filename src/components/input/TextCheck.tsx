"use client";
import type { DraftPage } from "./draft";

export function TextCheck({ pages, onChange, onContinue, onBack }: { pages: DraftPage[]; onChange: (p: DraftPage[]) => void; onContinue: () => void; onBack: () => void }) {
  return (
    <div className="stack">
      <p className="muted">
        This is the exact text that will be reviewed, kept in its original page order. Fix anything that was extracted incorrectly. Empty pages are flagged.
      </p>
      {pages.map((p, i) => (
        <div key={p.id} className="card pad">
          <div className="row spread">
            <label htmlFor={`tc-${p.id}`}>Page {i + 1}</label>
            <span className="small muted">{p.text.length.toLocaleString()} characters</span>
          </div>
          {!p.text.trim() && <p className="small error-text">This page has no text. If it was a scanned page, use photos for it or paste its text.</p>}
          <textarea id={`tc-${p.id}`} rows={Math.min(18, Math.max(6, p.text.split("\n").length + 1))} value={p.text} spellCheck={false} onChange={(e) => onChange(pages.map((x) => (x.id === p.id ? { ...x, text: e.target.value } : x)))} />
        </div>
      ))}
      <div className="row spread">
        <button className="btn" onClick={onBack}>Back</button>
        <button className="btn btn-primary" data-testid="continue" disabled={!pages.some((p) => p.text.trim())} onClick={onContinue}>
          Continue
        </button>
      </div>
    </div>
  );
}
