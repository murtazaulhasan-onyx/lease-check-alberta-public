/**
 * Renders synthetic input fixtures from src/fixtures/leases.ts:
 *  - public/fixtures/photos/L05-p{1,2}.png  "phone photos" of a printed page (slight tilt, shading).
 *    Page 1 has a glare patch over the left half of the "8" in "$1,800", a realistic OCR trap
 *    that the user must correct during proofing.
 *  - public/fixtures/pdf/L01-text.pdf      selectable-text PDF (2 pages, page boundaries preserved)
 *  - public/fixtures/pdf/L05-scan.pdf      image-only PDF (no selectable text)
 *  - public/fixtures/pdf/L13-text.pdf      8-page selectable-text PDF (one sample page per PDF page)
 *  - public/fixtures/pdf/L13-mixed.pdf     same, but pages 7-8 are images only (scanned schedule and
 *    signature page): exercises per-page states and OCR recovery with original page numbers
 * Run: npm run fixtures:render   (requires `npx playwright install chromium`)
 *      npm run fixtures:render -- --l13   (only the L13 PDFs; leaves the other fixtures untouched)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { LEASE_BY_ID } from "../src/fixtures/leases";

const OUT = join(__dirname, "..", "public", "fixtures");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function paperHtml(text: string, opts: { glareOn?: string; tilt?: number }) {
  let body = esc(text);
  if (opts.glareOn) body = body.replace(esc(opts.glareOn), `$1,<span class="g">8<i></i></span>00`);
  return `<!doctype html><html><head><style>
  body{margin:0;background:radial-gradient(circle at 30% 20%,#8a8070,#4d463d);width:1240px;height:1650px;display:grid;place-items:center;overflow:hidden}
  .paper{width:1000px;min-height:1380px;background:linear-gradient(105deg,#fbfaf6 0%,#f3f0e8 55%,#e9e4d8 100%);box-shadow:0 30px 60px rgba(0,0,0,.45);padding:80px 90px;box-sizing:border-box;
    transform:rotate(${opts.tilt ?? 1.2}deg);font:25px/1.55 "Times New Roman",serif;color:#1d1b18;white-space:pre-wrap}
  .g{position:relative;display:inline-block}
  .g i{position:absolute;left:-1px;top:2px;width:52%;height:80%;background:linear-gradient(90deg,#fbfaf6,#f7f5ef);filter:blur(1px)}
  </style></head><body><div class="paper">${body}</div></body></html>`;
}

async function renderL13() {
  mkdirSync(join(OUT, "pdf"), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1240, height: 1650 } });
  const l13 = LEASE_BY_ID.L13;
  await page.setContent(
    `<!doctype html><html><head><style>@page{size:Letter;margin:0.8in}body{font:10.5pt/1.4 "Times New Roman",serif;white-space:pre-wrap}.pb{break-after:page}</style></head><body>${l13.pages
      .map((p, i) => `<div class="${i < l13.pages.length - 1 ? "pb" : ""}">${esc(p)}</div>`)
      .join("")}</body></html>`,
  );
  const text = await page.pdf({ format: "Letter", printBackground: false });
  writeFileSync(join(OUT, "pdf", "L13-text.pdf"), text);
  const scans: Buffer[] = [];
  for (const i of [6, 7]) {
    await page.setContent(paperHtml(l13.pages[i], { tilt: i === 6 ? 0.6 : -0.5 }));
    scans.push(await page.screenshot({ type: "png" }));
  }
  await browser.close();
  const src = await PDFDocument.load(text);
  if (src.getPageCount() !== l13.pages.length) throw new Error(`L13 rendered to ${src.getPageCount()} PDF pages, expected ${l13.pages.length}`);
  const mixed = await PDFDocument.create();
  for (const p of await mixed.copyPages(src, [0, 1, 2, 3, 4, 5])) mixed.addPage(p);
  for (const png of scans) {
    const img = await mixed.embedPng(png);
    mixed.addPage([612, 812]).drawImage(img, { x: 0, y: 0, width: 612, height: 812 });
  }
  writeFileSync(join(OUT, "pdf", "L13-mixed.pdf"), await mixed.save());
  console.log("render-fixtures: wrote L13-text.pdf and L13-mixed.pdf");
}

async function main() {
  if (process.argv.includes("--l13")) return renderL13();
  mkdirSync(join(OUT, "photos"), { recursive: true });
  mkdirSync(join(OUT, "pdf"), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1240, height: 1650 } });

  const l05 = LEASE_BY_ID.L05;
  for (const [i, text] of l05.pages.entries()) {
    await page.setContent(paperHtml(text, { glareOn: i === 0 ? "$1,800" : undefined, tilt: i === 0 ? 1.2 : -0.8 }));
    writeFileSync(join(OUT, "photos", `L05-p${i + 1}.png`), await page.screenshot({ type: "png" }));
  }

  const l01 = LEASE_BY_ID.L01;
  await page.setContent(
    `<!doctype html><html><head><style>@page{size:Letter;margin:1in}body{font:11pt/1.45 "Times New Roman",serif;white-space:pre-wrap}.pb{break-after:page}</style></head><body>${l01.pages
      .map((p, i) => `<div class="${i < l01.pages.length - 1 ? "pb" : ""}">${esc(p)}</div>`)
      .join("")}</body></html>`,
  );
  writeFileSync(join(OUT, "pdf", "L01-text.pdf"), await page.pdf({ format: "Letter", printBackground: false }));
  await browser.close();

  const scan = await PDFDocument.create();
  for (let i = 1; i <= 2; i++) {
    const png = await scan.embedPng(readFileSync(join(OUT, "photos", `L05-p${i}.png`)));
    const p = scan.addPage([612, 812]);
    p.drawImage(png, { x: 0, y: 0, width: 612, height: 812 });
  }
  writeFileSync(join(OUT, "pdf", "L05-scan.pdf"), await scan.save());
  console.log("render-fixtures: wrote photos and PDFs to public/fixtures");
}
main();
