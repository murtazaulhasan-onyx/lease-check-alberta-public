/** Input limits shared by the browser (early feedback) and the server (enforcement). */
export const LIMITS = {
  maxRequestBytes: 256 * 1024,
  maxPages: 30,
  maxCharsPerPage: 20_000,
  maxTotalChars: 60_000,
  maxPdfBytes: 10 * 1024 * 1024,
  maxPhotoBytes: 12 * 1024 * 1024,
  maxPhotos: 10,
  photoTypes: ["image/jpeg", "image/png", "image/webp"],
  pdfTypes: ["application/pdf"],
  /** Below this many characters per page on average, a PDF is treated as image-only. */
  minTextCharsPerPdfPage: 40,
} as const;
