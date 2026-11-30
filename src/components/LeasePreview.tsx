"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { PreviewData } from "@/lib/preview";
import { LabelIcon } from "./results/LabelBadge";

/**
 * Landing-page signature moment: a synthetic lease as a layered paper document. Selecting a
 * highlighted clause (click, tap, Enter or Space) reveals what the check found and the official
 * law beside it. Depth is CSS only; flat on small screens and with reduced motion.
 */
export function LeasePreview({ data }: { data: PreviewData }) {
  const [selected, setSelected] = useState<string | null>(null);
  const detailId = useId();
  const detailRef = useRef<HTMLDivElement>(null);
  // On narrow screens the finding appears below the document: bring it into view.
  useEffect(() => {
    if (!selected || !detailRef.current || window.matchMedia("(min-width: 720px)").matches) return;
    const r = detailRef.current.getBoundingClientRect();
    if (r.top > window.innerHeight - 120)
      detailRef.current.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selected]);
  const f = data.findings.find((x) => x.key === selected) ?? null;
  const conflicts = data.findings.filter((x) => x.label === "potential_conflict").length;
  const fine = data.findings.filter((x) => x.label === "no_issue_found").length;

  return (
    <figure className="preview" data-has-selection={!!f} data-testid="lease-preview" aria-labelledby={`${detailId}-cap`}>
      <figcaption id={`${detailId}-cap`} className="preview-cap small">
        <strong>Try it:</strong> select a highlighted clause. Example lease {data.sampleId} is synthetic; results are the app&apos;s own rule checks.
      </figcaption>
      <div className="preview-grid">
        <div className="paper-stage">
          <div className="paper-stack">
          <div className="sheet sheet-2" aria-hidden />
          <div className="sheet sheet-1" aria-hidden />
          <div className="paper" aria-label={`Synthetic lease ${data.sampleId}`}>
            <div className="paper-head">
              {data.header.map((h, i) => (
                <p key={h} className={i === 0 ? "paper-title" : "paper-sub"}>{h}</p>
              ))}
            </div>
            {data.clauses.map((c) => (
              <p key={c.ref} className="paper-clause">
                {c.parts.map((p, i) =>
                  p.findingKey ? (
                    <button
                      key={i}
                      type="button"
                      className={`clause-mark mark-${p.label}`}
                      aria-pressed={selected === p.findingKey}
                      aria-controls={detailId}
                      aria-label={`${p.text} (${p.label === "potential_conflict" ? "potential conflict" : "checked, no issue found"})`}
                      data-testid={`preview-mark-${p.findingKey}`}
                      onClick={() => setSelected(selected === p.findingKey ? null : p.findingKey!)}
                    >
                      {p.text}
                    </button>
                  ) : (
                    <span key={i}>{p.text}</span>
                  ),
                )}
              </p>
            ))}
          </div>
          </div>
        </div>

        <div id={detailId} ref={detailRef} className="preview-detail" aria-live="polite" data-testid="preview-detail">
          {!f ? (
            <div className="preview-intro">
              <p className="preview-intro-lead">
                In this excerpt, <strong>{conflicts} term{conflicts === 1 ? "" : "s"} may conflict</strong> with Alberta law and {fine} {fine === 1 ? "was" : "were"} checked
                with no issue found.
              </p>
              <ul className="preview-legend small">
                <li><span className="swatch swatch-conflict" aria-hidden /> Potential conflict</li>
                <li><span className="swatch swatch-noissue" aria-hidden /> Checked, no issue found</li>
              </ul>
            </div>
          ) : (
            <div className="preview-card" key={f.key}>
              <p className={`label label-${f.label === "potential_conflict" ? "conflict" : "noissue"}`}>
                <LabelIcon label={f.label} />
                {f.labelText}
              </p>
              <h3 className="preview-title">{f.ruleTitle}</h3>
              <p className="small">{f.explanation}</p>
              <div className="preview-pair">
                <section className="lease-panel" aria-label="Your lease says">
                  <h4 className="panel-kicker">Your lease says</h4>
                  <blockquote className="evidence">{f.quote}</blockquote>
                </section>
                <section className="law-panel" aria-label="Alberta law says">
                  <h4 className="panel-kicker citation-kicker">
                    {f.law.citation.replace(/ s\. .*/, "")} {f.law.provision}
                  </h4>
                  <blockquote className="official"><p>{f.law.text}</p></blockquote>
                  <p className="small muted">
                    <a href={f.law.url} target="_blank" rel="noopener noreferrer">Official text</a>
                    {f.law.currentAsOf ? ` · current as of ${f.law.currentAsOf}` : ""}
                  </p>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>
    </figure>
  );
}
