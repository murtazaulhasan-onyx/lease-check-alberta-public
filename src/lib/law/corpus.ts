/**
 * Server-side access to the verified provision-level index (src/data/corpus.json).
 *
 * Retrieval works on "units": a numbered subsection with all of its clauses, or a whole section
 * when it has no numbered subsections. Each unit carries its contextual heading (instrument,
 * Part, section heading) so that lexical retrieval sees the same context a reader would.
 * Never import this module from client components: it bundles the full index.
 */
import corpus from "../../data/corpus.json";

export interface CorpusProvision {
  id: string;
  instrumentId: string;
  section: string;
  path: string[];
  level: string;
  heading: string;
  part?: string;
  text: string;
}

export interface CorpusInstrument {
  id: string;
  title: string;
  citation: string;
  kind: "legislation" | "regulation";
  url: string;
  currentAsOf?: string;
  scopeRole: "core" | "scope" | "procedural" | "historical";
  attribution: string;
  sha256: string;
}

export interface RetrievalUnit {
  /** Provision ID of the subsection (or section) that heads this unit. */
  id: string;
  instrumentId: string;
  section: string;
  /** e.g. "RTA s. 23(4)" */
  citation: string;
  /** e.g. "Residential Tenancies Act · Part 2 Tenancy Agreements · Entry of premises" */
  context: string;
  /** Verbatim text of the unit with clause labels. */
  text: string;
  provisionIds: string[];
}

export const INDEX_VERSION: string = corpus.corpusVersion;
export const INDEX_INSTRUMENTS = corpus.instruments as unknown as CorpusInstrument[];
export const INDEX_INSTRUMENT_BY_ID: Record<string, CorpusInstrument> = Object.fromEntries(INDEX_INSTRUMENTS.map((i) => [i.id, i]));
export const PROVISIONS = corpus.provisions as CorpusProvision[];
export const PROVISION_BY_ID: Record<string, CorpusProvision> = Object.fromEntries(PROVISIONS.map((p) => [p.id, p]));
export const SECTIONS = corpus.sections as { id: string; instrumentId: string; section: string; heading: string; part?: string; text: string; history: string; repealed: boolean; provisionIds: string[] }[];
export const SECTION_BY_ID = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));

const shortCite = (instId: string) => (instId === "RTA" ? "RTA" : INDEX_INSTRUMENT_BY_ID[instId]?.citation ?? instId);
export const provisionCitation = (id: string) => {
  const p = PROVISION_BY_ID[id];
  return p ? `${shortCite(p.instrumentId)} ${id.replace(/^[A-Z0-9]+-s/, "s. ")}` : id;
};
/** "RTA-s23(4)(a)" -> "RTA-s23" */
export const sectionIdOf = (provisionId: string) => provisionId.replace(/\(.*$/, "");

function buildUnits(): RetrievalUnit[] {
  const units: RetrievalUnit[] = [];
  for (const s of SECTIONS) {
    if (s.repealed) continue;
    const inst = INDEX_INSTRUMENT_BY_ID[s.instrumentId];
    const provs = s.provisionIds.map((id) => PROVISION_BY_ID[id]);
    const subs = provs.filter((p) => p.level === "subsection");
    const context = [inst.title, s.part, s.heading].filter(Boolean).join(" · ");
    const render = (ps: CorpusProvision[], dropFirstLabel = false) =>
      ps.map((p, i) => (i === 0 && dropFirstLabel ? p.text : `(${p.path[p.path.length - 1]}) ${p.text}`)).join(" ");
    if (!subs.length) {
      const rest = provs.filter((p) => p.level !== "section");
      const lead = provs.find((p) => p.level === "section");
      units.push({
        id: s.id,
        instrumentId: s.instrumentId,
        section: s.section,
        citation: `${shortCite(s.instrumentId)} s. ${s.section}`,
        context,
        text: [lead?.text, render(rest)].filter(Boolean).join(" "),
        provisionIds: s.provisionIds,
      });
      continue;
    }
    for (const sub of subs) {
      const children = provs.filter((p) => p.path[0] === sub.path[0] && p.level !== "section");
      units.push({
        id: sub.id,
        instrumentId: s.instrumentId,
        section: s.section,
        citation: `${shortCite(s.instrumentId)} s. ${s.section}(${sub.path[0]})`,
        context,
        text: render(children, true),
        provisionIds: children.map((c) => c.id),
      });
    }
  }
  return units;
}

export const UNITS: RetrievalUnit[] = buildUnits();
export const UNIT_BY_ID: Record<string, RetrievalUnit> = Object.fromEntries(UNITS.map((u) => [u.id, u]));
/** Unit that contains a provision. */
export const UNIT_OF_PROVISION: Record<string, string> = Object.fromEntries(UNITS.flatMap((u) => u.provisionIds.map((p) => [p, u.id])));

/** Instruments a review may retrieve from. Historical instruments are never retrieved. */
export const RETRIEVABLE_INSTRUMENTS = new Set(INDEX_INSTRUMENTS.filter((i) => i.scopeRole !== "historical").map((i) => i.id));

// ---- definitions (RTA s. 1(1)) ----
export interface Definition {
  term: string;
  provisionId: string;
}
export const DEFINITIONS: Definition[] = PROVISIONS.filter((p) => p.instrumentId === "RTA" && p.section === "1" && p.level === "clause")
  .map((p) => ({ term: p.text.match(/^“([^”]+)”/)?.[1]?.toLowerCase() ?? "", provisionId: p.id }))
  .filter((d) => d.term.length > 2);

/** Definitions of terms used in a passage (whole-word, case-insensitive). */
export function definitionsUsedIn(text: string): Definition[] {
  const t = text.toLowerCase();
  return DEFINITIONS.filter((d) => new RegExp(`(^|[^a-z])${d.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(t));
}

// ---- explicit cross-references ----
/**
 * Unit IDs referenced by a unit's text: "section 14(4)", "sections 8 and 12", "subsection (3)",
 * and "section 14(4) of the Act" from a regulation (resolved to the RTA).
 */
export function crossReferences(unit: RetrievalUnit): string[] {
  const out = new Set<string>();
  const re = /\b(sub)?sections?\s+((?:\d+(?:\.\d+)?)?(?:\(\d+(?:\.\d+)?\))?)((?:\s*(?:,|and|or)\s*\(?\d+(?:\.\d+)?\)?(?:\(\d+(?:\.\d+)?\))?)*)(\s+of\s+the\s+(?:Act|Residential Tenancies Act))?/gi;
  for (const m of unit.text.matchAll(re)) {
    const inst = m[4] || unit.instrumentId === "RTA" ? "RTA" : unit.instrumentId;
    const refs = [m[2], ...(m[3]?.match(/\(?\d+(?:\.\d+)?\)?(?:\(\d+(?:\.\d+)?\))?/g) ?? [])].filter(Boolean);
    for (const r of refs) {
      let id: string;
      if (m[1]) {
        // "subsection (3)" -> same section
        const n = r.replace(/[()]/g, "");
        id = `${unit.instrumentId}-s${unit.section}(${n})`;
      } else {
        const sm = r.match(/^(\d+(?:\.\d+)?)(?:\((\d+(?:\.\d+)?)\))?$/);
        if (!sm) continue;
        id = sm[2] ? `${inst}-s${sm[1]}(${sm[2]})` : `${inst}-s${sm[1]}`;
      }
      const target = UNIT_BY_ID[id] ? id : UNIT_OF_PROVISION[id] ?? (UNITS.find((u) => u.id.startsWith(`${id}(`))?.id ?? null);
      if (target && target !== unit.id) out.add(target);
    }
  }
  return [...out];
}

/** Full verified context for the "full corpus" comparator: every retrievable unit. */
export function allRetrievableUnitIds(): string[] {
  return UNITS.filter((u) => RETRIEVABLE_INSTRUMENTS.has(u.instrumentId)).map((u) => u.id);
}

/** Resolve a supplied source ID (a retrieval unit or a single provision such as a definition). */
export function sourceItem(id: string): { id: string; citation: string; context: string; text: string; instrumentId: string; section: string } | null {
  const u = UNIT_BY_ID[id];
  if (u) return { id, citation: u.citation, context: u.context, text: u.text, instrumentId: u.instrumentId, section: u.section };
  const p = PROVISION_BY_ID[id];
  if (!p) return null;
  const inst = INDEX_INSTRUMENT_BY_ID[p.instrumentId];
  return { id, citation: provisionCitation(id), context: [inst.title, p.part, p.heading].filter(Boolean).join(" · "), text: p.text, instrumentId: p.instrumentId, section: p.section };
}
