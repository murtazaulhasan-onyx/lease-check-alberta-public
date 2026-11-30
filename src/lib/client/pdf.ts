"use client";
import { LIMITS } from "../limits";

export interface PdfExtraction {
  pages: string[];
  pageCount: number;
  /** True when the PDF has (almost) no selectable text — likely scanned or image-only. */
  imageOnly: boolean;
  emptyPages: number[];
}

export class PdfError extends Error {}

/** Extract selectable text in the browser, page by page, in original order. The file never leaves the device. */
export async function extractPdfText(file: File): Promise<PdfExtraction> {
  if (file.size > LIMITS.maxPdfBytes) throw new PdfError(`PDFs are limited to ${LIMITS.maxPdfBytes / 1024 / 1024} MB.`);
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...head) !== "%PDF-") throw new PdfError("This file isn't a PDF.");

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, enableXfa: false });
  let doc;
  try {
    doc = await task.promise;
  } catch {
    throw new PdfError("This PDF couldn't be opened. It may be damaged or password-protected.");
  }
  try {
    if (doc.numPages > LIMITS.maxPages) throw new PdfError(`PDFs are limited to ${LIMITS.maxPages} pages.`);
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str;
        if (item.hasEOL) text += "\n";
      }
      pages.push(text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim());
      page.cleanup();
    }
    const emptyPages = pages.map((p, i) => (p.length < LIMITS.minTextCharsPerPdfPage ? i + 1 : 0)).filter(Boolean);
    const total = pages.reduce((n, p) => n + p.length, 0);
    return { pages, pageCount: doc.numPages, imageOnly: total < LIMITS.minTextCharsPerPdfPage * doc.numPages, emptyPages };
  } finally {
    await task.destroy();
  }
}

/**
 * Render PDF pages to PNG images in the browser (for OCR recovery of pages without selectable
 * text). Nothing is uploaded; images exist only as Blobs in this tab. Original page order is kept.
 */
export async function renderPdfPages(file: File, onPage?: (done: number, total: number) => void, maxSide = 2200): Promise<Blob[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), enableXfa: false });
  const doc = await task.promise;
  try {
    if (doc.numPages > LIMITS.maxPages) throw new PdfError(`PDFs are limited to ${LIMITS.maxPages} pages.`);
    const out: Blob[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(3, maxSide / Math.max(base.width, base.height));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      out.push(await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new PdfError("A page couldn't be rendered."))), "image/png")));
      page.cleanup();
      onPage?.(i, doc.numPages);
    }
    return out;
  } finally {
    await task.destroy();
  }
}
