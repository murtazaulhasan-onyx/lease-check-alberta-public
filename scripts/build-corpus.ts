/**
 * Builds the versioned, provision-level legal index from official King's Printer HTML.
 *
 *   npm run corpus:build            # parse corpus/sources/*.html -> src/data/corpus.json + audit
 *   npm run corpus:build -- --fetch # re-download sources first and report any hash change
 *
 * Every provision keeps a stable ID (e.g. "RTA-s43(1)(a)"), its section heading (sidenote), Part,
 * amendment citation, source URL and consolidation date. The table of contents printed in each
 * consolidation is parsed separately and every TOC entry must match a parsed section (audit).
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "corpus", "sources");
const manifest = JSON.parse(readFileSync(join(ROOT, "corpus", "manifest.json"), "utf8")) as Manifest;

interface ManifestInstrument {
  id: string;
  file: string;
  title: string;
  citation: string;
  kind: "legislation" | "regulation";
  openGovId: string;
  isbn: string;
  url: string;
  firstPublished: string;
  scopeRole: "core" | "scope" | "procedural" | "historical";
  role: string;
}
interface Manifest {
  corpusVersion: string;
  retrieved: string;
  rights: { statement: string; url: string; checked: string; officialNotice: string };
  instruments: ManifestInstrument[];
  excluded: { title: string; reason: string }[];
}

export interface Provision {
  /** Stable ID: `${instrument}-s${section}` + `(${sub})` + `(${clause})` + `(${subclause})`. */
  id: string;
  instrumentId: string;
  section: string;
  /** Path below the section, e.g. ["1", "a", "i"]. Empty for the section's own text. */
  path: string[];
  level: "section" | "subsection" | "clause" | "subclause" | "paragraph";
  heading: string;
  part?: string;
  text: string;
}

export interface CorpusSection {
  id: string;
  instrumentId: string;
  section: string;
  heading: string;
  part?: string;
  /** Full section text with labels, for full-context review and display. */
  text: string;
  /** Amendment history line printed under the section (empty when none). */
  history: string;
  repealed: boolean;
  provisionIds: string[];
}

const args = process.argv.slice(2);

async function main() {
  if (args.includes("--fetch")) await fetchAll();
  const instruments: unknown[] = [];
  const sections: CorpusSection[] = [];
  const provisions: Provision[] = [];
  const audit: { instrumentId: string; tocEntries: number; parsedSections: number; missingFromBody: string[]; missingFromToc: string[]; repealedSections: string[]; headingMismatches: string[] }[] = [];

  for (const inst of manifest.instruments) {
    const buf = readFileSync(join(SRC, inst.file));
    const sha256 = createHash("sha256").update(buf).digest("hex");
    const html = new TextDecoder("utf-8").decode(buf);
    const currentAsOf = toIso(html.match(/Current as of ([A-Z][a-z]+ \d{1,2}, \d{4})/)?.[1]);
    const parsed = parseInstrument(inst.id, html);
    instruments.push({ ...inst, sha256, currentAsOf, attribution: `© Alberta King's Printer, ${inst.firstPublished}.` });
    sections.push(...parsed.sections);
    provisions.push(...parsed.provisions);

    const bodyNums = new Set(parsed.sections.map((s) => s.section));
    const tocNums = new Map(parsed.toc.map((t) => [t.section, t.heading]));
    // A section printed without a sidenote takes its heading from the official TOC.
    for (const s of parsed.sections)
      if (!s.heading && tocNums.get(s.section)) {
        s.heading = tocNums.get(s.section)!;
        for (const p of parsed.provisions) if (p.instrumentId === inst.id && p.section === s.section) p.heading = s.heading;
      }
    const headingMismatches: string[] = [];
    for (const s of parsed.sections) {
      const t = tocNums.get(s.section);
      if (t && norm(t) !== norm(s.heading)) headingMismatches.push(`s. ${s.section}: TOC "${t}" vs body "${s.heading}"`);
    }
    audit.push({
      instrumentId: inst.id,
      tocEntries: parsed.toc.length,
      parsedSections: parsed.sections.length,
      missingFromBody: [...tocNums.keys()].filter((n) => !bodyNums.has(n)),
      // Repealed sections are printed in the body but dropped from the TOC; that is expected.
      missingFromToc: parsed.toc.length ? parsed.sections.filter((s) => !s.repealed && !tocNums.has(s.section)).map((s) => s.section) : [],
      repealedSections: parsed.sections.filter((s) => s.repealed).map((s) => s.section),
      headingMismatches,
    });
  }

  const out = {
    corpusVersion: manifest.corpusVersion,
    retrieved: manifest.retrieved,
    builtBy: "scripts/build-corpus.ts",
    rights: manifest.rights,
    instruments,
    excluded: manifest.excluded,
    audit,
    sections,
    provisions,
  };
  writeFileSync(join(ROOT, "src", "data", "corpus.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`Wrote ${sections.length} sections, ${provisions.length} provisions.`);
  writeExcerpts(out.corpusVersion, instruments as { id: string }[], provisions);
  let problems = 0;
  for (const a of audit) {
    const bad = a.missingFromBody.length + a.missingFromToc.length;
    problems += bad;
    console.log(
      `${a.instrumentId.padEnd(7)} TOC ${String(a.tocEntries).padStart(3)} · parsed ${String(a.parsedSections).padStart(3)}` +
        (a.missingFromBody.length ? ` · in TOC, not parsed: ${a.missingFromBody.join(", ")}` : "") +
        (a.missingFromToc.length ? ` · parsed, not in TOC: ${a.missingFromToc.join(", ")}` : "") +
        (a.headingMismatches.length ? ` · heading mismatches: ${a.headingMismatches.length}` : ""),
    );
  }
  if (problems && !args.includes("--allow-gaps")) {
    console.error(`Audit found ${problems} TOC/body discrepancies. Fix the parser or pass --allow-gaps and document them.`);
    process.exit(1);
  }
}

/**
 * Small client-safe module with only the provisions the authority cards quote (the full index is
 * server-side). Card provision IDs are read from the authorities source to avoid an import cycle.
 */
function writeExcerpts(version: string, instruments: { id: string }[], provisions: Provision[]) {
  const src = readFileSync(join(ROOT, "src", "lib", "law", "authorities.ts"), "utf8");
  const ids = [...new Set([...src.matchAll(/provisions: \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])))].sort();
  const byId = new Map(provisions.map((p) => [p.id, p.text]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length) throw new Error(`Authority cards cite provisions not in the index: ${missing.join(", ")}`);
  const pick = (i: Record<string, unknown>) => ({ id: i.id, title: i.title, citation: i.citation, kind: i.kind, url: i.url, currentAsOf: i.currentAsOf, attribution: i.attribution, scopeRole: i.scopeRole, sha256: i.sha256 });
  const body =
    `// GENERATED by scripts/build-corpus.ts — do not edit. Verbatim text from the verified index.
` +
    `export const CORPUS_VERSION = ${JSON.stringify(version)};
` +
    `export const CORPUS_INSTRUMENTS = ${JSON.stringify(instruments.map((i) => pick(i as Record<string, unknown>)), null, 1)} as const;
` +
    `export const PROVISION_TEXT: Record<string, string> = ${JSON.stringify(Object.fromEntries(ids.map((id) => [id, byId.get(id)])), null, 1)};
`;
  writeFileSync(join(ROOT, "src", "lib", "law", "excerpts.generated.ts"), body);
  console.log(`Wrote excerpts.generated.ts (${ids.length} provisions quoted by authority cards).`);
}

async function fetchAll() {
  for (const inst of manifest.instruments) {
    const res = await fetch(inst.url, { headers: { "User-Agent": "lease-check-corpus-builder/1.0" } });
    if (!res.ok) throw new Error(`${inst.id}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const path = join(SRC, inst.file);
    let before = "";
    try {
      before = createHash("sha256").update(readFileSync(path)).digest("hex");
    } catch {}
    const after = createHash("sha256").update(buf).digest("hex");
    writeFileSync(path, buf);
    console.log(`${inst.id}: ${before === after ? "unchanged" : before ? "CHANGED — review the diff before committing" : "new"} (${after.slice(0, 12)})`);
  }
}

// ---------------------------------------------------------------- parsing

const ENT: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", sect: "§", eacute: "é" };
function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => (n === "8209" ? "-" : String.fromCodePoint(Number(n))))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
const textOf = (html: string) =>
  decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""))
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function toIso(s?: string) {
  if (!s) return undefined;
  const m = s.match(/([A-Z][a-z]+) (\d{1,2}), (\d{4})/);
  if (!m) return undefined;
  return `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

const LABEL = /^\(([0-9]+(?:\.[0-9]+)?|[a-z]{1,2}(?:\.[0-9]+)?|[ivxl]+(?:\.[0-9]+)?|[A-Z](?:\.[0-9]+)?)\)\s*/;

function parseInstrument(instId: string, html: string) {
  const start = html.indexOf('class="htmlDocument"');
  const body = start >= 0 ? html.slice(start) : html;
  const paras = [...body.matchAll(/<p class=([A-Za-z0-9]+)[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({ cls: m[1], inner: m[2] }));

  const toc: { section: string; heading: string }[] = [];
  const sections: CorpusSection[] = [];
  const provisions: Provision[] = [];
  let part: string | undefined;
  let pendingHeading = "";
  let pendingSub = "";
  let sec: CorpusSection | null = null;
  let lines: string[] = [];
  let sub = "";
  let clause = "";
  let subclause = "";
  let last: Provision | null = null;

  const close = () => {
    if (!sec) return;
    sec.text = lines.join("\n");
    sec.repealed = /^(repealed|\(?repealed)/i.test(sec.text.replace(/^\S+\s+/, "")) || /^Repealed\b/i.test(sec.text);
    sections.push(sec);
    sec = null;
    lines = [];
  };
  const addProv = (path: string[], level: Provision["level"], text: string) => {
    if (!sec) return;
    const id = `${sec.id}${path.map((p) => `(${p})`).join("")}`;
    // Duplicate labels can occur when a consolidation prints a repealed clause; keep the first.
    if (provisions.some((p) => p.id === id)) return;
    const p: Provision = { id, instrumentId: instId, section: sec.section, path, level, heading: sec.heading, part: sec.part, text };
    provisions.push(p);
    sec.provisionIds.push(id);
    last = p;
  };

  for (const { cls, inner } of paras) {
    const t = textOf(inner);
    if (!t && cls !== "Section") continue;
    switch (cls) {
      case "TOCContents": {
        const m = t.match(/^(\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)*)\s+(.*)$/);
        if (m) for (const n of m[1].split(/\s*,\s*/)) toc.push({ section: n, heading: m[2] });
        break;
      }
      case "PartTitle":
        close();
        part = t;
        break;
      case "Sidenote":
      case "SidenoteXSB":
        close();
        pendingHeading = pendingHeading && !sec ? `${pendingHeading} ${t}` : t;
        break;
      case "Sidenote2":
        // Second-level sidenote: heads the next section if one follows, else the next subsection.
        pendingSub = t;
        break;
      case "Section":
      case "SectionXSB": {
        close();
        const num = textOf(inner.match(/<span class=SectionNumber>([\s\S]*?)<\/span>\s*<\/span>|<span class=SectionNumber>([\s\S]*?)<\/span>/)?.[0] ?? "").trim() || t.match(/^(\d+(?:\.\d+)?)/)?.[1] || "";
        const rest = t.slice(t.indexOf(num) + num.length).trim();
        if (!num) continue;
        sec = { id: `${instId}-s${num}`, instrumentId: instId, section: num, heading: pendingHeading || pendingSub, part, text: "", history: "", repealed: false, provisionIds: [] };
        pendingHeading = pendingSub = "";
        sub = clause = subclause = "";
        lines.push(`${num} ${rest}`);
        const m = rest.match(LABEL);
        if (m && /^\d/.test(m[1])) {
          sub = m[1];
          addProv([], "section", rest);
          addProv([sub], "subsection", rest.slice(m[0].length));
        } else addProv([], "section", rest);
        break;
      }
      case "Subsection": {
        if (!sec) break;
        if (pendingSub) lines.push(`[${pendingSub}]`);
        pendingSub = "";
        lines.push(t);
        const m = t.match(LABEL);
        if (!m) { appendLast(t); break; }
        sub = m[1];
        clause = subclause = "";
        addProv([sub], "subsection", t.slice(m[0].length));
        break;
      }
      case "Clause": {
        if (!sec) break;
        lines.push(`  ${t}`);
        const m = t.match(LABEL);
        if (!m) { appendLast(t); break; }
        clause = m[1];
        subclause = "";
        addProv(sub ? [sub, clause] : [clause], "clause", t.slice(m[0].length));
        break;
      }
      case "Subclause": {
        if (!sec) break;
        lines.push(`    ${t}`);
        const m = t.match(LABEL);
        if (!m) { appendLast(t); break; }
        subclause = m[1];
        addProv([...(sub ? [sub] : []), ...(clause ? [clause] : []), subclause], "subclause", t.slice(m[0].length));
        break;
      }
      case "Paragraph": {
        if (!sec) break;
        lines.push(`      ${t}`);
        const m = t.match(LABEL);
        if (!m) { appendLast(t); break; }
        addProv([...(sub ? [sub] : []), ...(clause ? [clause] : []), ...(subclause ? [subclause] : []), m[1]], "paragraph", t.slice(m[0].length));
        break;
      }
      case "andoror":
        if (sec) {
          lines.push(`  ${t}`);
          appendLast(t);
        }
        break;
      case "Citation":
        if (sec) sec.history = [sec.history, t].filter(Boolean).join(" ");
        break;
      case "Heading":
        close();
        break;
      default:
        break;
    }
  }
  close();

  function appendLast(t: string) {
    if (last) last.text = `${last.text} ${t}`;
  }
  // Parent provisions (a subsection that introduces clauses) keep their lead-in text; the full
  // section text is always available on the section record for context.
  return { toc, sections, provisions };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
