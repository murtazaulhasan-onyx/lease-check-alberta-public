import type { Clause, LeasePage } from "./types";

const NUMBERED = /^[ \t]*(?:(?:Clause|Section|Article)\s+)?(\d{1,2}(?:\.\d{1,2}){0,2})[.)]?[ \t]+(?=\S)/i;
/** Unnumbered title-case heading line such as "Governing Law. ..." starts its own clause. */
const HEADING = /^[ 	]*((?:[A-Z][a-z]+)(?: (?:[A-Z][a-z]+|of|and|to)){0,4})\.[ 	]+(?=[A-Z])/;
const SCHEDULE = /^[ \t]*((?:Schedule|Addendum|Appendix|Amendment)\s+[A-Z0-9]{1,3})\b[ \t.:—-]*/i;
/** A schedule title line ("SCHEDULE A — BUILDING RULES", "Schedule B:"): numbered items below it belong to it. */
const SCHEDULE_TITLE = /^[ \t]*(?:Schedule|Addendum|Appendix)\s+[A-Z0-9]{1,3}[ \t]*(?:[—:–-]|$)/i;
/** An all-capitals heading line on its own after the first clause ("SIGNATURES"). */
const CAPS_HEADING = /^[ \t]*([A-Z][A-Z]+(?: [A-Z]+){0,4})[ \t]*$/;

/**
 * Split confirmed pages into clauses, preserving page boundaries and original order.
 * Numbered lines ("4.", "12.2", "Clause 7") and schedules/addenda start a new clause;
 * text before the first marker on page 1 becomes paragraph-referenced preamble ("¶1").
 * A clause never spans pages: a continuation at the top of a page becomes "<ref> (cont.)".
 */
export function segmentLease(pages: LeasePage[]): Clause[] {
  const clauses: Clause[] = [];
  let para = 0;
  let lastRef: string | null = null;
  let n = 0;
  /** Inside a schedule, numbered items are referred to as "Schedule A, item 6" so they can't be confused with clause 6. */
  let schedule: string | null = null;

  for (const page of pages) {
    const text = page.text.replace(/\r\n?/g, "\n");
    const lines: { start: number; end: number; line: string }[] = [];
    let pos = 0;
    for (const line of text.split("\n")) {
      lines.push({ start: pos, end: pos + line.length, line });
      pos += line.length + 1;
    }

    let current: { ref: string; heading?: string; start: number; end: number } | null = null;
    const flush = () => {
      if (!current) return;
      const body = text.slice(current.start, current.end).trim();
      if (body.length > 0) {
        const lead = text.slice(current.start, current.end).search(/\S/);
        const start = current.start + Math.max(0, lead);
        clauses.push({ id: `c${++n}`, ref: current.ref, heading: current.heading, page: page.number, text: body, start, end: start + body.length });
      }
      current = null;
    };

    for (const { start, end, line } of lines) {
      const num = NUMBERED.exec(line);
      const sch = SCHEDULE.exec(line);
      const caps = !num && !sch && clauses.length > 0 ? CAPS_HEADING.exec(line) : null;
      if (caps) {
        flush();
        schedule = null;
        const ref = caps[1].charAt(0) + caps[1].slice(1).toLowerCase();
        current = { ref, heading: ref, start, end };
        lastRef = ref;
        continue;
      }
      const hd: RegExpExecArray | null = !num && !sch && (clauses.length > 0 || current) ? HEADING.exec(line) : null;
      if (hd && !/^(The|This|If|A|An|In|On|At|Each|All|No|Any)$/.test(hd[1].split(" ")[0])) {
        flush();
        current = { ref: hd[1], heading: hd[1], start, end };
        lastRef = current.ref;
        continue;
      }
      if (num || sch) {
        flush();
        const base = num ? num[1] : titleCase(sch![1].replace(/\s+/g, " "));
        if (sch && !num) schedule = SCHEDULE_TITLE.test(line) ? base : null;
        const ref = num && schedule ? `${schedule}, item ${base}` : base;
        const rest = line.slice((num ?? sch)![0].length);
        const heading = /^([A-Z][A-Za-z ,'&/-]{2,60})[.:—-]/.exec(rest)?.[1]?.trim();
        current = { ref, heading, start, end };
        lastRef = current.ref;
        continue;
      }
      if (!current) {
        if (line.trim() === "") continue;
        // Unnumbered block: either a continuation from the previous page or a preamble paragraph.
        if (lastRef && start === firstContentStart(lines)) current = { ref: `${lastRef} (cont.)`, start, end };
        else current = { ref: `¶${++para}`, start, end };
        continue;
      }
      if (line.trim() === "" && current.ref.startsWith("¶")) {
        flush();
        continue;
      }
      current.end = end;
    }
    flush();
  }
  return clauses;
}

function firstContentStart(lines: { start: number; line: string }[]): number {
  return lines.find((l) => l.line.trim() !== "")?.start ?? 0;
}

function titleCase(ref: string) {
  return ref.replace(/^(schedule|addendum|appendix|amendment)/i, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase());
}

/** Whitespace-insensitive, quote-style-insensitive normalization used for span verification. */
export function normalizeForMatch(s: string): string {
  return s
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** True if `quote` is a verifiable span of `text` (after normalization). */
export function containsSpan(text: string, quote: string): boolean {
  const q = normalizeForMatch(quote);
  if (q.length < 3) return false;
  return normalizeForMatch(text).includes(q);
}

/** Locate a quote inside raw text, returning raw offsets (for highlighting), tolerant of whitespace. */
export function locateSpan(text: string, quote: string): { start: number; end: number } | null {
  const direct = text.indexOf(quote);
  if (direct >= 0) return { start: direct, end: direct + quote.length };
  const parts = quote
    .trim()
    .split(/\s+/)
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['\u2019]/g, "['\u2019]").replace(/["\u201C\u201D]/g, '["\u201C\u201D]'));
  if (!parts.length) return null;
  const re = new RegExp(parts.join("\\s+"), "i");
  const m = re.exec(text);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}
