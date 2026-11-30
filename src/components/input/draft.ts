import type { OcrWord } from "@/lib/client/ocr";

export interface DraftPage {
  id: string;
  text: string;
  rotation: number;
  /** Photo pages only. Object URL of the original image (session memory only). */
  imageUrl?: string;
  /** Rotated rendering used for display and OCR overlays. */
  viewUrl?: string;
  file?: Blob;
  fileName?: string;
  ocr?: { status: "idle" | "running" | "done" | "error"; progress: number; meanConfidence?: number; uncertain: OcrWord[]; message?: string; job?: string };
  reviewed?: boolean;
  /** PDF recovery: "pdf" = selectable text kept from the PDF; "ocr" = recognized from the rendered page. */
  textSource?: "pdf" | "ocr";
}

let n = 0;
export const newPageId = () => `p${Date.now().toString(36)}${(++n).toString(36)}`;
