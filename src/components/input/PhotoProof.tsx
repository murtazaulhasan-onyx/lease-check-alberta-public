"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { recognize, rotatedCanvas, type OcrWord } from "@/lib/client/ocr";
import { LIMITS } from "@/lib/limits";
import { photoPage, validatePhoto } from "./PhotoInput";
import type { DraftPage } from "./draft";

interface Props {
  pages: DraftPage[];
  onChange: (pages: DraftPage[]) => void;
  confirmed: boolean;
  onConfirm: (yes: boolean) => void;
  onContinue: () => void;
  onBack: () => void;
  say: (m: string) => void;
}

export function PhotoProof({ pages, onChange, confirmed, onConfirm, onContinue, onBack, say }: Props) {
  const [current, setCurrent] = useState(0);
  const [showMarks, setShowMarks] = useState(true);
  const pagesRef = useRef(pages);
  useLayoutEffect(() => {
    pagesRef.current = pages;
  }, [pages]);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const page = pages[Math.min(current, pages.length - 1)];

  const patch = (id: string, p: Partial<DraftPage>) => onChange(pagesRef.current.map((x) => (x.id === id ? { ...x, ...p } : x)));

  // Run OCR on pages that need it, one at a time, entirely in the browser.
  // Each job carries a token; a result is applied only if the page still holds that job
  // (a rotation/replacement during recognition starts a new job and the old result is dropped).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const running = pages.some((p) => p.ocr?.status === "running");
  useEffect(() => {
    if (running) return;
    const next = pages.find((p) => p.ocr?.status === "idle" && p.file);
    if (!next) return;
    const job = `${next.id}:${Date.now()}`;
    const live = () => {
      const cur = pagesRef.current.find((x) => x.id === next.id);
      return mounted.current && cur?.ocr?.status === "running" && cur.ocr.job === job ? cur : null;
    };
    patch(next.id, { ocr: { status: "running", progress: 0, uncertain: [], job } });
    (async () => {
      try {
        const canvas = await rotatedCanvas(next.file!, next.rotation);
        const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/png"));
        const viewUrl = URL.createObjectURL(blob);
        const res = await recognize(canvas, (pr) => {
          const cur = live();
          if (cur?.ocr && pr - cur.ocr.progress > 0.08) patch(next.id, { ocr: { ...cur.ocr, progress: pr } });
        });
        if (!live()) return URL.revokeObjectURL(viewUrl);
        const idx = pagesRef.current.findIndex((x) => x.id === next.id);
        patch(next.id, { text: res.text, viewUrl, reviewed: false, ocr: { status: "done", progress: 1, meanConfidence: res.meanConfidence, uncertain: res.uncertain, job } });
        say(`Page ${idx + 1} text recognized${res.uncertain.length ? `, with ${res.uncertain.length} word${res.uncertain.length === 1 ? "" : "s"} to double-check` : ""}.`);
      } catch {
        if (live()) patch(next.id, { ocr: { status: "error", progress: 0, uncertain: [], job, message: "Text recognition failed for this photo. Type the text or replace the photo." } });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, running]);

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= pages.length) return;
    const next = [...pages];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    setCurrent(j);
    say(`Moved to position ${j + 1} of ${pages.length}. Page order changed; confirmation reset.`);
  };
  const rotate = (p: DraftPage) => {
    patch(p.id, { rotation: (p.rotation + 90) % 360, ocr: { status: "idle", progress: 0, uncertain: [] }, viewUrl: undefined, reviewed: false });
    say("Rotated. Text will be recognized again.");
  };
  const remove = (i: number) => {
    const next = pages.filter((_, k) => k !== i);
    onChange(next);
    setCurrent(Math.max(0, Math.min(i, next.length - 1)));
    say(`Page removed. ${next.length} page${next.length === 1 ? "" : "s"} left.`);
  };
  const replace = (i: number, f: File | undefined) => {
    if (!f) return;
    const err = validatePhoto(f);
    if (err) return say(err);
    const next = [...pages];
    next[i] = { ...photoPage(f, f.name), id: next[i].id };
    onChange(next);
    say(`Photo for page ${i + 1} replaced. Text will be recognized again.`);
  };
  const add = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => !validatePhoto(f)).slice(0, LIMITS.maxPhotos - pages.length);
    if (!files.length) return;
    onChange([...pages, ...files.map((f) => photoPage(f, f.name))]);
    say(`${files.length} page${files.length === 1 ? "" : "s"} added at the end.`);
  };

  const selectWord = (w: OcrWord) => {
    const ta = textRef.current;
    if (!ta) return;
    const idx = ta.value.indexOf(w.text);
    ta.focus();
    if (idx >= 0) ta.setSelectionRange(idx, idx + w.text.length);
  };

  const allDone = pages.length > 0 && pages.every((p) => p.ocr?.status === "done" || p.ocr?.status === "error");
  const reviewedCount = pages.filter((p) => p.reviewed).length;
  const allReviewed = reviewedCount === pages.length && pages.length > 0;
  // At least one page must have text; a page with no text can be confirmed explicitly and is left out of the review.
  const hasText = pages.some((p) => p.text.trim().length > 0);
  if (!page) {
    return (
      <div className="card pad">
        <p>All pages were removed.</p>
        <button className="btn" onClick={onBack}>Add photos</button>
      </div>
    );
  }
  const pi = pages.indexOf(page);

  return (
    <div className="proof stack">
      <ol className="proof-steps small" aria-label="Proofing steps" data-testid="proof-steps">
        <li data-done={allDone}>
          <span className="n" aria-hidden>{allDone ? "✓" : "1"}</span>
          <span><strong>Read the photos.</strong> Text is recognized on this device{allDone ? "." : "…"}</span>
        </li>
        <li data-done={allReviewed}>
          <span className="n" aria-hidden>{allReviewed ? "✓" : "2"}</span>
          <span><strong>Compare each page</strong> with its photo, especially every number ({reviewedCount}/{pages.length} done).</span>
        </li>
        <li data-done={confirmed}>
          <span className="n" aria-hidden>{confirmed ? "✓" : "3"}</span>
          <span><strong>Confirm the transcript.</strong> Any later change resets this.</span>
        </li>
      </ol>
      <div className="card pad proof-strip-card">
        <div className="row spread">
          <p className="small" id="proof-progress" aria-live="polite">
            <strong>{reviewedCount} of {pages.length}</strong> page{pages.length === 1 ? "" : "s"} compared
            {!allDone && " · recognizing text…"}
          </p>
          <label className="btn btn-sm">
            Add pages
            <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => add(e.target.files)} />
          </label>
        </div>
        <div className="progress" aria-hidden>
          <span style={{ width: `${(reviewedCount / pages.length) * 100}%` }} />
        </div>
        <ol className="proof-strip" aria-label="Pages in order">
          {pages.map((p, i) => (
            <li key={p.id} data-current={i === pi}>
              <button className="thumb" onClick={() => setCurrent(i)} aria-label={`Page ${i + 1}${p.reviewed ? ", compared" : ""}${i === pi ? ", currently shown" : ""}`} aria-current={i === pi ? "true" : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.viewUrl ?? p.imageUrl} alt="" style={p.viewUrl ? undefined : { transform: `rotate(${p.rotation}deg)` }} />
                <span className="thumb-n">{i + 1}</span>
                {p.reviewed && <span className="thumb-ok" aria-hidden>✓</span>}
                {p.ocr?.status === "running" && <span className="thumb-busy spinner" aria-hidden />}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="proof-grid card">
        <figure className="proof-image">
          <figcaption className="row spread">
            <span>
              <strong>Photo, page {pi + 1}</strong> <span className="muted small">{page.fileName}</span>
            </span>
            <span className="row proof-tools">
              <button className="btn btn-sm btn-icon" onClick={() => move(pi, -1)} disabled={pi === 0} aria-label={`Move page ${pi + 1} earlier`} title="Move earlier">←</button>
              <button className="btn btn-sm btn-icon" onClick={() => move(pi, 1)} disabled={pi === pages.length - 1} aria-label={`Move page ${pi + 1} later`} title="Move later">→</button>
              <button className="btn btn-sm" onClick={() => rotate(page)} aria-label={`Rotate page ${pi + 1} 90 degrees`}>Rotate</button>
              <label className="btn btn-sm">
                Replace
                <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Replace photo for page ${pi + 1}`} onChange={(e) => replace(pi, e.target.files?.[0])} />
              </label>
              <button className="btn btn-sm btn-ghost" onClick={() => remove(pi)} aria-label={`Remove page ${pi + 1}`}>Remove</button>
            </span>
          </figcaption>
          <div className="image-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={page.viewUrl ?? page.imageUrl} alt={`Photo of lease page ${pi + 1}`} style={page.viewUrl ? undefined : { transform: `rotate(${page.rotation}deg)` }} />
            {showMarks && page.viewUrl &&
              page.ocr?.uncertain.map((w, k) => (
                <button
                  key={k}
                  className="ocr-mark"
                  style={{ left: `${w.box.x * 100}%`, top: `${w.box.y * 100}%`, width: `${w.box.w * 100}%`, height: `${w.box.h * 100}%` }}
                  onClick={() => selectWord(w)}
                  aria-label={`Uncertain word "${w.text}", ${Math.round(w.confidence)}% confidence. Select in transcript.`}
                  title={`"${w.text}" · ${Math.round(w.confidence)}%`}
                />
              ))}
          </div>
        </figure>

        <div className="proof-text">
          <div className="row spread">
            <label htmlFor={`t-${page.id}`}>Transcript, page {pi + 1}</label>
            {page.textSource === "pdf" ? (
              <span className="small muted" data-testid="text-source-pdf">Selectable text from the PDF (not OCR)</span>
            ) : (
              page.ocr?.status === "done" && <span className="small muted">Recognition confidence {Math.round(page.ocr.meanConfidence ?? 0)}%</span>
            )}
          </div>
          {page.ocr?.status === "running" && (
            <p className="small" role="status">
              <span className="spinner" aria-hidden /> Reading text on your device… {Math.round((page.ocr.progress ?? 0) * 100)}%
            </p>
          )}
          {page.ocr?.status === "error" && <p className="small error-text" role="alert">{page.ocr.message}</p>}
          {page.ocr?.status === "done" && !page.text.trim() && (
            <p className="small notice-scope" data-testid="page-no-text">
              No text was recognized on this page. Type it if the image has text, or mark it as checked to leave it out. Pages left out are listed as not reviewed.
            </p>
          )}
          <textarea
            id={`t-${page.id}`}
            ref={textRef}
            data-testid="transcript"
            rows={16}
            value={page.text}
            disabled={page.ocr?.status === "running"}
            onChange={(e) => patch(page.id, { text: e.target.value, reviewed: false })}
            spellCheck={false}
            aria-describedby={`h-${page.id}`}
          />
          <p id={`h-${page.id}`} className="small muted">
            Compare with the photo line by line. Fix missing words, numbers (especially amounts, days and hours) and punctuation.
          </p>
          <NumbersToVerify text={page.text} onPick={(start, end) => {
            const ta = textRef.current;
            if (!ta) return;
            ta.focus();
            ta.setSelectionRange(start, end);
          }} />
          {page.ocr?.uncertain && page.ocr.uncertain.length > 0 && (
            <div className="uncertain">
              <div className="row spread">
                <strong className="small">Words to double-check ({page.ocr.uncertain.length})</strong>
                <label className="check small">
                  <input type="checkbox" checked={showMarks} onChange={(e) => setShowMarks(e.target.checked)} /> Mark them on the photo
                </label>
              </div>
              <ul className="chips" role="list">
                {page.ocr.uncertain.slice(0, 40).map((w, k) => (
                  <li key={k}>
                    <button className="chip" onClick={() => selectWord(w)} title={`${Math.round(w.confidence)}% confidence`}>
                      {w.text}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <label className="check page-check">
            <input
              type="checkbox"
              data-testid="page-reviewed"
              checked={!!page.reviewed}
              disabled={page.ocr?.status === "running" || page.ocr?.status === "idle"}
              onChange={(e) => {
                patch(page.id, { reviewed: e.target.checked });
                if (e.target.checked && pi < pages.length - 1) say(`Page ${pi + 1} marked as compared.`);
              }}
            />
            <span>
              {page.text.trim()
                ? <>I compared page {pi + 1}&apos;s transcript with its photo.</>
                : <>Page {pi + 1} has no text to transcribe (blank or unreadable). I checked the image; leave this page out of the review.</>}
            </span>
          </label>
          <div className="row">
            <button className="btn btn-sm" disabled={pi === 0} onClick={() => setCurrent(pi - 1)}>Previous page</button>
            <button className="btn btn-sm" disabled={pi === pages.length - 1} onClick={() => setCurrent(pi + 1)}>Next page</button>
          </div>
        </div>
      </div>

      <div className={`card pad confirm-card ${confirmed ? "is-confirmed" : ""}`}>
        <h3>Confirm before analysis</h3>
        <p className="small muted">Only the confirmed text is analyzed. The photos stay on this device. If you change anything after confirming, you&apos;ll need to confirm again.</p>
        <label className="check">
          <input type="checkbox" data-testid="confirm-transcript" checked={confirmed} disabled={!allReviewed || !allDone || !hasText} onChange={(e) => onConfirm(e.target.checked)} />
          <span>
            I compared every transcript with its photo, corrected any errors, and checked that the pages are complete and in the right order ({pages.length} page
            {pages.length === 1 ? "" : "s"}).
          </span>
        </label>
        {!allReviewed && <p className="small muted">Mark each page as compared to enable confirmation.</p>}
        <div className="row spread">
          <button className="btn" onClick={onBack}>Back</button>
          <button className="btn btn-primary" data-testid="continue" disabled={!confirmed} onClick={onContinue}>
            Continue to review
          </button>
        </div>
      </div>
    </div>
  );
}

/** Every amount and duration in the transcript. OCR can misread digits with high confidence
 * (e.g. a glare-covered "8" read as "3"), so these are always listed for checking. */
function NumbersToVerify({ text, onPick }: { text: string; onPick: (start: number, end: number) => void }) {
  const re = /\$\s?\d[\d,]*(?:\.\d{2})?|\b\d{1,4}\s?(?:days?|hours?|weeks?|months?|years?|a\.m\.|p\.m\.|%)/gi;
  const found = [...text.matchAll(re)].map((m) => ({ v: m[0], start: m.index!, end: m.index! + m[0].length }));
  if (!found.length) return null;
  return (
    <div className="uncertain numbers" data-testid="numbers-to-verify">
      <strong className="small">Numbers to verify against the photo ({found.length})</strong>
      <p className="small muted">Recognition can misread digits even when it reports high confidence. Check each one.</p>
      <ul className="chips" role="list">
        {found.map((n, k) => (
          <li key={k}>
            <button className="chip chip-num" onClick={() => onPick(n.start, n.end)}>{n.v}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
