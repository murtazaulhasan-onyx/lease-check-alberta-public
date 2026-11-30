/**
 * Retrieval over the verified provision-level index (server-side).
 *
 * Modes (same provider, model, prompt and output schema in every mode):
 *  - "bm25"        Baseline. BM25 over retrieval units (a subsection with its clauses, or a
 *                  section) with contextual headings (instrument · Part · section heading), then
 *                  one hop of explicit cross-references and substantive definitions from RTA s. 1.
 *  - "curated_all" Every unit quoted by the hand-picked authority cards (~50 provisions). This is
 *                  the old "full_act" mode, renamed: it was never the full Act.
 *  - "full_corpus" Every retrievable unit of the verified index (the RTA and its in-force
 *                  regulations, ~170K characters). The genuine full-context comparator.
 *
 * No embeddings or vector store. Semantic or hybrid retrieval is deferred until measured misses
 * justify it (see docs/EVALUATION.md).
 */
import { AUTHORITIES, AUTHORITY_BY_ID, INSTRUMENTS } from "./law/authorities";
import { allRetrievableUnitIds, crossReferences, definitionsUsedIn, RETRIEVABLE_INSTRUMENTS, UNIT_BY_ID, UNIT_OF_PROVISION, UNITS, type RetrievalUnit } from "./law/corpus";
import type { Rule } from "./law/rules";
import type { Clause, RetrievalMode } from "./types";

export const RETRIEVAL_VERSION = "bm25-units-xref-defs-siblings-v4";
export const TOP_K = 4;
export const PER_SENTENCE = 2;
export const MAX_RANKED = 6;
export const MAX_XREF = 2;
export const MAX_DEFS = 2;
/** Sibling subsections are added only for short sections (total characters), at most this many per clause. */
export const SIBLING_SECTION_MAX_CHARS = 1200;
export const MAX_SIBLINGS = 3;

/** Accept the names used by earlier versions (requests, eval history). */
export function normalizeMode(m: string | undefined): RetrievalMode {
  if (m === "curated_all" || m === "full_act") return "curated_all";
  if (m === "full_corpus") return "full_corpus";
  return "bm25";
}

export const MODE_LABEL: Record<RetrievalMode, string> = {
  bm25: "BM25 over the verified index (with headings, cross-references and definitions)",
  curated_all: "All curated sections (subset of the index, not the full Act)",
  full_corpus: "Full verified corpus (RTA and in-force regulations)",
};

const STOP = new Set(
  "a an and are as at be by for from has have if in into is it its of on or shall such that the their then there these this to under was were will with may must not any all tenant landlord tenants landlords premises lease agreement residential tenancy act section subsection".split(" "),
);
// Defined terms too general to be worth supplying as extra context.
const GENERIC_TERMS = new Set(["landlord", "tenant", "residential premises", "residential tenancy agreement", "prescribed", "minister", "court", "director", "tenancy agreement"]);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

function stem(t: string): string {
  return t.replace(/(ing|edly|ed|es|s)$/u, (m, _g, off) => (off >= 3 ? "" : m));
}

// Retrieval vocabulary from the authority cards (our words, not legal text) is attached to the
// units the card quotes. It is documented as a retrieval aid and never shown as law.
const CARD_KEYWORDS = new Map<string, string[]>();
for (const a of AUTHORITIES) {
  if (INSTRUMENTS[a.instrumentId].kind === "guidance") continue;
  for (const p of a.provisions) {
    const u = UNIT_OF_PROVISION[p];
    if (u) CARD_KEYWORDS.set(u, [...(CARD_KEYWORDS.get(u) ?? []), ...a.keywords]);
  }
}

interface Doc {
  u: RetrievalUnit;
  tf: Map<string, number>;
  len: number;
}
const DOCS: Doc[] = UNITS.filter((u) => RETRIEVABLE_INSTRUMENTS.has(u.instrumentId)).map((u) => {
  const kw = CARD_KEYWORDS.get(u.id) ?? [];
  const toks = tokenize([u.context, u.context, u.text, ...kw, ...kw].join(" "));
  const tf = new Map<string, number>();
  for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
  return { u, tf, len: toks.length };
});
const AVG = DOCS.reduce((s, d) => s + d.len, 0) / DOCS.length;
const DF = new Map<string, number>();
for (const d of DOCS) for (const t of d.tf.keys()) DF.set(t, (DF.get(t) ?? 0) + 1);

export function bm25(query: string): { id: string; score: number }[] {
  const q = [...new Set(tokenize(query))];
  const N = DOCS.length;
  const k1 = 1.2;
  const b = 0.75;
  return DOCS.map((d) => {
    let score = 0;
    for (const t of q) {
      const f = d.tf.get(t);
      if (!f) continue;
      const df = DF.get(t) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / AVG)));
    }
    return { id: d.u.id, score };
  })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score);
}

const CURATED_UNITS = [
  ...new Set(
    AUTHORITIES.filter((a) => INSTRUMENTS[a.instrumentId].kind !== "guidance" && RETRIEVABLE_INSTRUMENTS.has(a.instrumentId))
      .flatMap((a) => a.provisions.map((p) => UNIT_OF_PROVISION[p]))
      .filter(Boolean),
  ),
];

export interface RetrievalTrace {
  ranked: string[];
  crossRefs: string[];
  /** Other subsections of a short section that was ranked (keeps a provision with its neighbours). */
  siblings: string[];
  definitions: string[];
}

// Short sections: the units of each section whose total text is small enough to supply whole.
const SHORT_SECTION_UNITS = new Map<string, string[]>();
{
  const bySection = new Map<string, RetrievalUnit[]>();
  for (const u of UNITS) bySection.set(`${u.instrumentId}-s${u.section}`, [...(bySection.get(`${u.instrumentId}-s${u.section}`) ?? []), u]);
  for (const [sec, us] of bySection) if (us.length > 1 && us.reduce((n, u) => n + u.text.length, 0) <= SIBLING_SECTION_MAX_CHARS) SHORT_SECTION_UNITS.set(sec, us.map((u) => u.id));
}

/** Unit IDs supplied to the review for each clause, plus how each was found (bm25 mode). */
export function retrieveForClauses(clauses: Clause[], mode: RetrievalMode): { supplied: Record<string, string[]>; trace: Record<string, RetrievalTrace> } {
  const supplied: Record<string, string[]> = {};
  const trace: Record<string, RetrievalTrace> = {};
  const all = mode === "full_corpus" ? allRetrievableUnitIds() : mode === "curated_all" ? CURATED_UNITS : null;
  for (const c of clauses) {
    if (all) {
      supplied[c.id] = all;
      continue;
    }
    const ranked: string[] = bm25(`${c.heading ?? ""} ${c.text}`).slice(0, TOP_K).map((r) => r.id);
    const sentences = c.text.split(/(?<![ap]\.m)(?<=[.!?])\s+(?=[A-Z])/);
    if (sentences.length > 1) for (const s of sentences) for (const r of bm25(s).slice(0, PER_SENTENCE)) if (!ranked.includes(r.id)) ranked.push(r.id);
    const top = ranked.slice(0, MAX_RANKED);
    const siblings: string[] = [];
    for (const id of top) {
      const u = UNIT_BY_ID[id];
      for (const sib of SHORT_SECTION_UNITS.get(`${u.instrumentId}-s${u.section}`) ?? []) if (!top.includes(sib) && !siblings.includes(sib)) siblings.push(sib);
    }
    const crossRefs: string[] = [];
    for (const id of top) for (const x of crossReferences(UNIT_BY_ID[id])) if (!top.includes(x) && !siblings.includes(x) && !crossRefs.includes(x) && RETRIEVABLE_INSTRUMENTS.has(UNIT_BY_ID[x].instrumentId)) crossRefs.push(x);
    const defs: string[] = [];
    const text = top.map((id) => UNIT_BY_ID[id].text).join(" ");
    for (const d of definitionsUsedIn(text)) {
      if (GENERIC_TERMS.has(d.term)) continue;
      const u = UNIT_OF_PROVISION[d.provisionId];
      if (u && !defs.includes(d.provisionId)) defs.push(d.provisionId);
    }
    // Definitions are supplied at clause (provision) level, not as the whole s. 1(1) unit.
    supplied[c.id] = [...top, ...siblings.slice(0, MAX_SIBLINGS), ...crossRefs.slice(0, MAX_XREF), ...defs.slice(0, MAX_DEFS)];
    trace[c.id] = { ranked: top, siblings: siblings.slice(0, MAX_SIBLINGS), crossRefs: crossRefs.slice(0, MAX_XREF), definitions: defs.slice(0, MAX_DEFS) };
  }
  return { supplied, trace };
}

/**
 * True when a provision the rule's condition relies on was supplied for the clause (provision
 * level). Rules without `requiredProvisions` fall back to the card-level check.
 */
export function ruleGrounded(rule: Pick<Rule, "requiredProvisions" | "primaryAuthorityId">, suppliedIds: string[]): boolean {
  if (!rule.requiredProvisions?.length) return cardSupplied(rule.primaryAuthorityId, suppliedIds);
  return rule.requiredProvisions.some((p) => suppliedIds.includes(UNIT_OF_PROVISION[p] ?? p) || suppliedIds.includes(p));
}

/** True when the supplied IDs include a unit (or definition) quoted by the given authority card. */
export function cardSupplied(cardId: string, suppliedIds: string[]): boolean {
  const card = AUTHORITY_BY_ID[cardId];
  if (!card) return false;
  const units = new Set(card.provisions.map((p) => UNIT_OF_PROVISION[p]).filter(Boolean));
  return suppliedIds.some((id) => units.has(id) || card.provisions.includes(id));
}
