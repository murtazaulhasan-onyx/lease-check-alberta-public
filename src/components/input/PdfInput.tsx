"use client";
import { useState } from "react";
import { pageRanges } from "@/lib/approval";
import { extractPdfText, PdfError, renderPdfPages, type PdfExtraction } from "@/lib/client/pdf";
import { LIMITS } from "@/lib/limits";
import type { Draft } from "../ReviewApp";
import { newPageId } from "./draft";

/**
 * PDF intake, entirely in the browser. Every page keeps its original number and an explicit state:
 * text found, or no selectable text (likely an image). For pages without text, the renter can
 * recover them with OCR on this device; recovered and original text then go through the same
 * proofing and confirmation as photos. The PDF file is never uploaded.
 */
export function PdfInput({ onReady, onPhotos, onPaste }: { onReady: (d: Draft) => void; onPhotos: () => void; onPaste: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ file: File; ex: PdfExtraction } | null>(null);

  const title = (f: File) => f.name.replace(/\.pdf$/i, "");
  const handle = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setFound(null);
    if (!LIMITS.pdfTypes.includes(file.type as "application/pdf") && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF file.");
      return;
    }
    setBusy("Reading PDF…");
    try {
      const ex = await extractPdfText(file);
      // Every page has text: straight to checking the text.
      if (!ex.emptyPages.length) onReady({ source: "pdf", title: title(file), pages: ex.pages.map((t) => ({ id: newPageId(), text: t, rotation: 0 })) });
      else setFound({ file, ex });
    } catch (e) {
      setError(e instanceof PdfError ? e.message : "This PDF couldn't be read.");
    } finally {
      setBusy(null);
    }
  };

  const textOnly = () => {
    if (!found) return;
    // Pages without text stay in place (empty), so page numbers are preserved and they are shown as not reviewed.
    onReady({ source: "pdf", title: title(found.file), pages: found.ex.pages.map((t, i) => ({ id: newPageId(), text: found.ex.emptyPages.includes(i + 1) ? "" : t, rotation: 0 })) });
  };

  const recover = async () => {
    if (!found) return;
    setError(null);
    try {
      const images = await renderPdfPages(found.file, (d, t) => setBusy(`Preparing page ${d} of ${t} on this device…`));
      const pages = images.map((blob, i) => {
        const hasText = !found.ex.emptyPages.includes(i + 1);
        return {
          id: newPageId(),
          text: hasText ? found.ex.pages[i] : "",
          rotation: 0,
          file: blob,
          imageUrl: URL.createObjectURL(blob),
          fileName: `${title(found.file)}-page-${i + 1}.png`,
          textSource: hasText ? ("pdf" as const) : ("ocr" as const),
          ocr: hasText ? { status: "done" as const, progress: 1, uncertain: [] } : { status: "idle" as const, progress: 0, uncertain: [] },
        };
      });
      onReady({ source: "photo", title: `${title(found.file)} (PDF, text recovered)`, pages });
    } catch (e) {
      setError(e instanceof PdfError ? e.message : "The pages couldn't be prepared for text recognition.");
    } finally {
      setBusy(null);
    }
  };

  const ex = found?.ex;
  const withText = ex ? ex.pageCount - ex.emptyPages.length : 0;
  return (
    <div className="stack">
      <ul className="small muted limits-line" data-testid="pdf-limits">
        <li>PDF only, up to {LIMITS.maxPdfBytes / 1024 / 1024} MB and {LIMITS.maxPages} pages</li>
        <li>up to {LIMITS.maxTotalChars.toLocaleString()} characters of text per review</li>
        <li>read in your browser; the file is never uploaded</li>
      </ul>
      <label className="dropzone" htmlFor="pdf-file">
        <span className="btn">{busy ? <><span className="spinner" aria-hidden /> {busy}</> : "Choose a PDF"}</span>
        <input id="pdf-file" data-testid="pdf-input" className="sr-only" type="file" accept="application/pdf,.pdf" disabled={!!busy} onChange={(e) => handle(e.target.files?.[0])} />
      </label>
      {error && (
        <div className="banner banner-danger" role="alert" data-testid="pdf-problem">
          <strong>Couldn&apos;t use this PDF.</strong> {error}
        </div>
      )}
      {ex && (
        <div className="banner" role="region" aria-labelledby="pdf-pages-h" data-testid="pdf-pages">
          <p id="pdf-pages-h">
            <strong>{withText === 0 ? "No selectable text found." : `Some pages have no selectable text.`}</strong> {ex.pageCount} page{ex.pageCount === 1 ? "" : "s"}:{" "}
            {withText > 0 ? `text found on ${withText}; ` : ""}no text on {ex.emptyPages.length === 1 ? "page" : "pages"} {pageRanges(ex.emptyPages)}
            {withText === 0 ? " (probably a scan)." : " (probably images)."}
          </p>
          <ol className="pdf-page-states small" data-testid="pdf-page-states">
            {ex.pages.map((_, i) => {
              const empty = ex.emptyPages.includes(i + 1);
              return (
                <li key={i} data-state={empty ? "no-text" : "text"}>
                  Page {i + 1}: {empty ? "no selectable text, not processed yet" : "text found"}
                </li>
              );
            })}
          </ol>
          <p className="small">
            You can recover the missing pages with text recognition (OCR) on this device. You&apos;ll then check every page against its image and confirm the
            transcript before anything is sent. Page numbers stay as in the PDF.
          </p>
          <div className="row">
            <button className="btn btn-primary btn-sm" onClick={recover} disabled={!!busy} data-testid="pdf-recover">
              Recover with OCR on this device
            </button>
            {withText > 0 && (
              <button className="btn btn-sm" onClick={textOnly} disabled={!!busy} data-testid="pdf-text-only">
                Continue with the {withText} text page{withText === 1 ? "" : "s"} only
              </button>
            )}
            <button className="btn btn-sm" onClick={onPhotos} disabled={!!busy}>Use photos instead</button>
            <button className="btn btn-sm" onClick={onPaste} disabled={!!busy}>Paste text instead</button>
          </div>
        </div>
      )}
    </div>
  );
}
