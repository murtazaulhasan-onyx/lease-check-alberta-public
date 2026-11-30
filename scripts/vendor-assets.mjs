// Copies browser-side PDF and OCR assets from node_modules into public/vendor so the app works
// offline and never loads OCR code or language data from a CDN. Runs before dev and build.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const copies = [
  ["node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/vendor/pdfjs/pdf.worker.min.mjs"],
  ["node_modules/tesseract.js/dist/worker.min.js", "public/vendor/tesseract/worker.min.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "public/vendor/tesseract/core/tesseract-core-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "public/vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "public/vendor/tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "public/vendor/tesseract/lang/eng.traineddata.gz"],
  // Heading typeface (SIL Open Font License 1.1), Latin subset, weight axis only.
  ["node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2", "public/vendor/fonts/fraunces-latin-wght-normal.woff2"],
  ["node_modules/@fontsource-variable/fraunces/LICENSE", "public/vendor/fonts/Fraunces-OFL.txt"],
];
for (const [from, to] of copies) {
  const src = join(root, from);
  if (!existsSync(src)) {
    console.error(`vendor-assets: missing ${from}`);
    process.exit(1);
  }
  mkdirSync(dirname(join(root, to)), { recursive: true });
  cpSync(src, join(root, to));
}
console.log(`vendor-assets: copied ${copies.length} files to public/vendor`);
