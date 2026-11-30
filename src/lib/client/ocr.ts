"use client";
/**
 * Browser-side OCR with Tesseract.js. Worker, core and English language data are served from this
 * app (/vendor), so photos never leave the device and no CDN is contacted.
 */
import type { Worker } from "tesseract.js";

export interface OcrWord {
  text: string;
  confidence: number;
  /** Bounding box as fractions of the image (0–1) for overlay highlighting. */
  box: { x: number; y: number; w: number; h: number };
}

export interface OcrResult {
  text: string;
  meanConfidence: number;
  uncertain: OcrWord[];
}

export const UNCERTAIN_BELOW = 75;

let workerPromise: Promise<Worker> | null = null;

async function getWorker(onProgress?: (p: number) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, {
        workerPath: "/vendor/tesseract/worker.min.js",
        corePath: "/vendor/tesseract/core",
        langPath: "/vendor/tesseract/lang",
        gzip: true,
        cacheMethod: "none", // don't persist anything in IndexedDB
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text") progressListener?.(m.progress);
        },
      });
    })();
  }
  progressListener = onProgress;
  return workerPromise;
}
let progressListener: ((p: number) => void) | undefined;

/** Draw an image (with rotation) onto a canvas, downscaling very large photos. */
export async function rotatedCanvas(src: Blob, rotation: number, maxSide = 2600): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(src);
  const r = ((rotation % 360) + 360) % 360;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = r % 180 === 0 ? w : h;
  canvas.height = r % 180 === 0 ? h : w;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((r * Math.PI) / 180);
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  return canvas;
}

export async function recognize(canvas: HTMLCanvasElement, onProgress?: (p: number) => void): Promise<OcrResult> {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
  const words: OcrWord[] = [];
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines)
        for (const w of l.words)
          words.push({
            text: w.text,
            confidence: w.confidence,
            box: { x: w.bbox.x0 / canvas.width, y: w.bbox.y0 / canvas.height, w: (w.bbox.x1 - w.bbox.x0) / canvas.width, h: (w.bbox.y1 - w.bbox.y0) / canvas.height },
          });
  const uncertain = words.filter((w) => w.confidence < UNCERTAIN_BELOW && /[\w$]/.test(w.text));
  return { text: data.text.replace(/\n{3,}/g, "\n\n").trim(), meanConfidence: data.confidence, uncertain };
}

export async function terminateOcr() {
  if (workerPromise) {
    const w = await workerPromise;
    workerPromise = null;
    await w.terminate();
  }
}
