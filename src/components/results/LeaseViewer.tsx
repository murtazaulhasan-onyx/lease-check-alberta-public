"use client";
import { useEffect, useRef } from "react";
import { locateSpan } from "@/lib/segment";
import { partialDisclosure } from "@/lib/approval";
import type { Clause, Finding } from "@/lib/types";

/** Renders the confirmed lease text clause by clause (as React text, never HTML) and highlights evidence spans. */
export function LeaseViewer({ clauses, selected, pages }: { clauses: Clause[]; selected: Finding | null; pages?: { reviewed: number[]; total: number } }) {
  const partial = partialDisclosure(pages);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selected) return;
    const el = ref.current?.querySelector<HTMLElement>("mark[data-primary='true']") ?? ref.current?.querySelector<HTMLElement>(`[data-clause='${selected.clauseId}']`);
    el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selected]);

  return (
    <div className="lease-viewer" ref={ref} aria-label="Confirmed lease text">
      {partial && <p className="page-marker partial-marker" data-testid="evidence-partial">{partial}</p>}
      {clauses.map((c, i) => {
        const pageBreak = i === 0 || clauses[i - 1].page !== c.page;
        const spans = selected ? selected.evidence.filter((e) => e.clauseId === c.id) : [];
        return (
          <div key={c.id}>
            {pageBreak && <div className="page-marker">Page {c.page}</div>}
            <p className={`lease-clause ${selected?.clauseId === c.id ? "is-selected" : ""} ${spans.length ? "has-evidence" : ""}`} data-clause={c.id}>
              <span className="clause-ref">{c.ref.startsWith("¶") ? c.ref : `Clause ${c.ref}`}</span>
              {highlight(c.text, spans.map((s) => s.quote), selected?.clauseId === c.id)}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function highlight(text: string, quotes: string[], primary: boolean) {
  const ranges = quotes
    .map((q) => locateSpan(text, q))
    .filter((r): r is { start: number; end: number } => !!r)
    .sort((a, b) => a.start - b.start);
  if (!ranges.length) return text;
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.start < pos) return;
    out.push(text.slice(pos, r.start));
    out.push(
      <mark key={i} data-primary={primary && i === 0 ? "true" : undefined}>
        {text.slice(r.start, r.end)}
      </mark>,
    );
    pos = r.end;
  });
  out.push(text.slice(pos));
  return out;
}
