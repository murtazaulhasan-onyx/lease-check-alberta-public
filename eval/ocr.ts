/**
 * OCR evaluation, kept separate from analysis evaluation.
 *   npm run eval:ocr
 * For each photo fixture: OCR in Node with the same Tesseract build and language data the browser
 * uses, compute character/word error rates against the known transcript, then run the same
 * analysis on (a) raw OCR text and (b) the known transcript to show which differences are OCR
 * failures rather than analysis failures.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWorker } from "tesseract.js";
import { LEASES } from "../src/fixtures/leases";
import { runReview } from "../src/lib/pipeline";
import { createFixtureProvider } from "../src/lib/providers/fixture";

function levenshtein(a: string[], b: string[]) {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}
const norm = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

async function main() {
  const worker = await createWorker("eng", 1, { langPath: join(__dirname, "..", "public", "vendor", "tesseract", "lang"), gzip: true, cacheMethod: "none" });
  const out: unknown[] = [];
  const md: string[] = ["# OCR evaluation (separate from analysis)", "", `Generated ${new Date().toISOString()} · Tesseract.js eng 4.0.0_best_int`, ""];
  for (const lease of LEASES.filter((l) => l.photos?.length)) {
    const pages = [];
    for (const [i, src] of lease.photos!.entries()) {
      const t0 = Date.now();
      const { data } = await worker.recognize(join(__dirname, "..", "public", src));
      const truth = norm(lease.pages[i]);
      const got = norm(data.text);
      const cer = levenshtein([...got], [...truth]) / truth.length;
      const wer = levenshtein(got.split(" "), truth.split(" ")) / truth.split(" ").length;
      const truthWords = new Set(truth.split(" "));
      const wrongWords = got.split(" ").filter((w) => !truthWords.has(w));
      pages.push({ page: i + 1, ms: Date.now() - t0, meanConfidence: Math.round(data.confidence), cer, wer, wrongWords, text: data.text });
    }
    const provider = createFixtureProvider();
    const raw = await runReview(pages.map((p, i) => ({ number: i + 1, text: p.text })), { provider });
    const known = await runReview(lease.pages.map((text, i) => ({ number: i + 1, text })), { provider });
    const key = (r: typeof raw) => new Map(r.findings.map((f) => [`${f.clauseRef}|${f.ruleId}`, f.label]));
    const kr = key(raw);
    const kk = key(known);
    const diffs = [...new Set([...kr.keys(), ...kk.keys()])].filter((k) => kr.get(k) !== kk.get(k)).map((k) => ({ check: k, rawOcr: kr.get(k) ?? "none", knownTranscript: kk.get(k) ?? "none" }));
    out.push({ lease: lease.id, pages: pages.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== "text"))), analysisDifferencesCausedByOcr: diffs });
    md.push(`## ${lease.id}: ${lease.title}`, "", "| Page | Mean confidence | CER | WER | Time | Words not in transcript |", "|---|---|---|---|---|---|");
    for (const p of pages) md.push(`| ${p.page} | ${p.meanConfidence}% | ${(p.cer * 100).toFixed(1)}% | ${(p.wer * 100).toFixed(1)}% | ${p.ms} ms | ${p.wrongWords.slice(0, 8).join(" ") || "none"} |`);
    md.push("", "Analysis of raw (uncorrected) OCR vs. known transcript, same pipeline:", "");
    md.push(...(diffs.length ? diffs.map((d) => `- ${d.check}: raw OCR → ${d.rawOcr}; known transcript → ${d.knownTranscript}`) : ["- No differences."]), "");
  }
  await worker.terminate();
  md.push("CER/WER are computed on whitespace-normalized text. Differences above are OCR failures, not analysis failures; the photo flow requires the user to correct them before analysis.");
  mkdirSync(join(__dirname, "results"), { recursive: true });
  writeFileSync(join(__dirname, "results", "latest-ocr.json"), JSON.stringify(out, null, 2));
  writeFileSync(join(__dirname, "results", "latest-ocr.md"), md.join("\n"));
  console.log(md.join("\n"));
}
main();
