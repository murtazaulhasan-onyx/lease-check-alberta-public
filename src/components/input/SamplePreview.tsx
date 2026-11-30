"use client";
import { useEffect, useRef, useState } from "react";
import type { SampleInfo } from "./SamplePicker";

/**
 * Read a synthetic sample before choosing it. Everything shown is already in the page: opening,
 * paging and switching samples make no network request, no model call and reserve no review.
 * The expected results (answer key) are never shown or loaded here.
 */
export function SamplePreview({
  sample, customInput, onUse, onUsePhotos, onBack,
}: {
  sample: SampleInfo;
  customInput: boolean;
  onUse: () => void;
  onUsePhotos?: () => void;
  onBack: () => void;
}) {
  const [current, setCurrent] = useState(1);
  const pagesRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const total = sample.pages.length;
  const chars = sample.pages.reduce((n, p) => n + p.length, 0);

  useEffect(() => headRef.current?.focus(), [sample.id]);

  // Track the page in view while scrolling the stack.
  useEffect(() => {
    const root = pagesRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (vis) setCurrent(Number((vis.target as HTMLElement).dataset.page));
      },
      { root, threshold: [0.25, 0.6] },
    );
    root.querySelectorAll("[data-page]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sample.id]);

  const go = (n: number) => {
    const p = Math.min(total, Math.max(1, n));
    setCurrent(p);
    const el = pagesRef.current?.querySelector<HTMLElement>(`[data-page='${p}']`);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el && pagesRef.current) pagesRef.current.scrollTo({ top: el.offsetTop - pagesRef.current.offsetTop, behavior: reduce ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  };

  return (
    <div className="sample-preview" data-testid="sample-preview" aria-labelledby="sp-h">
      <div className="sp-head">
        <button className="btn btn-sm btn-ghost" onClick={onBack} data-testid="preview-back">
          ← All examples
        </button>
        <p className="sample-meta small">
          <span className="mono">{sample.id}</span> · synthetic, written by the project team · {total} page{total === 1 ? "" : "s"} · {chars.toLocaleString()} characters
        </p>
        <h3 id="sp-h" ref={headRef} tabIndex={-1}>
          {sample.title}
        </h3>
      </div>

      <div className="sp-about card pad">
        <h4>What this sample exercises</h4>
        <p className="small">{sample.summary}</p>
        {sample.tags.filter((t) => t !== "demo").length > 0 && (
          <p className="small muted">Topics: {sample.tags.filter((t) => t !== "demo").join(", ")}</p>
        )}
        <p className="small muted">
          Its expected results are kept separately for evaluation (a draft answer key, not reviewed by a lawyer) and are not shown here, so you can judge
          the review yourself.
        </p>
      </div>

      <nav className="sp-nav" aria-label="Pages of this sample">
        <button className="btn btn-sm" onClick={() => go(current - 1)} disabled={current <= 1} aria-label="Previous page">
          ‹
        </button>
        <ol className="sp-pages">
          {sample.pages.map((_, i) => (
            <li key={i}>
              <button
                className="btn btn-sm sp-page-btn"
                aria-current={current === i + 1 ? "page" : undefined}
                onClick={() => go(i + 1)}
                data-testid={`preview-page-${i + 1}`}
              >
                <span className="sr-only">Page </span>
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
        <button className="btn btn-sm" onClick={() => go(current + 1)} disabled={current >= total} aria-label="Next page">
          ›
        </button>
        <span className="small muted" aria-live="polite" data-testid="preview-position">
          Page {current} of {total}
        </span>
      </nav>

      <div className="sp-stack" ref={pagesRef} data-testid="preview-pages">
        {sample.pages.map((text, i) => (
          <article key={i} className="sp-sheet" data-page={i + 1} tabIndex={-1} aria-label={`Page ${i + 1} of ${total}`}>
            <header className="sp-sheet-head small">
              <span>Page {i + 1}</span>
              <span className="muted">of {total}</span>
            </header>
            {/* Rendered as text, never HTML. */}
            <div className="sp-text">{text}</div>
          </article>
        ))}
        {sample.photos.length > 0 && (
          <p className="small muted sp-photos-note">
            This sample also has {sample.photos.length} photographed page{sample.photos.length === 1 ? "" : "s"} for practising photo proofing.
          </p>
        )}
      </div>

      <div className="row spread sp-actions">
        <button className="btn" onClick={onBack}>
          Back to examples
        </button>
        <div className="row">
          {onUsePhotos && (
            <button className="btn" onClick={onUsePhotos} data-testid={`preview-photos-${sample.id}`}>
              {customInput ? "Use its photos" : "Practise photo proofing"}
            </button>
          )}
          <button className="btn btn-primary" onClick={onUse} data-testid="preview-use">
            Use this sample
          </button>
        </div>
      </div>
    </div>
  );
}
