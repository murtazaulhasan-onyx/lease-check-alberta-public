/**
 * Builds the coverage matrix: every section of every indexed instrument, with a status.
 *
 *   npm run coverage:build   -> src/data/coverage.json + docs/COVERAGE_MATRIX.md
 *
 * Status (one per section):
 *  - deterministic: an active rule's legal authority quotes this section
 *  - research:      a research-lead rule's authority quotes it, or annotated as needing interpretation
 *  - indexed:       in the verified index and retrievable as context; no rule
 *  - pending:       a lease-term topic that should get a rule; not built yet
 *  - excluded:      not retrieved (historical, repealed), with the reason
 * Derived statuses (deterministic, research-from-rules) come from the rule catalog, never by hand.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import corpus from "../src/data/corpus.json";
import { AUTHORITIES, INSTRUMENTS } from "../src/lib/law/authorities";
import { RULES } from "../src/lib/law/rules";

type Status = "deterministic" | "research" | "indexed" | "pending" | "excluded";
const ROOT = join(__dirname, "..");
const ann = JSON.parse(readFileSync(join(ROOT, "corpus", "coverage-annotations.json"), "utf8")) as {
  topics: Record<string, string>;
  sections: Record<string, { topic: string; status: Status; why: string }>;
  instrumentDefaults: Record<string, { topic: string; status: Status; why: string }>;
  topicsWithoutAuthority: { topic: string; item: string; why: string }[];
  needsQualifiedReview: string[];
};

// section id -> rules that rely on it
const rulesBySection = new Map<string, { id: string; status: "active" | "research_lead"; title: string }[]>();
for (const r of RULES)
  for (const cardId of r.authorityIds) {
    const card = AUTHORITIES.find((a) => a.id === cardId);
    if (!card || INSTRUMENTS[card.instrumentId].kind === "guidance") continue;
    for (const sec of new Set(card.provisions.map((p) => p.replace(/\(.*$/, "")))) {
      const list = rulesBySection.get(sec) ?? [];
      if (!list.some((x) => x.id === r.id)) list.push({ id: r.id, status: r.status, title: r.title });
      rulesBySection.set(sec, list);
    }
  }

const RULE_TOPIC: Record<string, string> = { deposit: "deposits", entry: "entry", rent: "rent", rent_increase: "rent", subletting: "subletting", ending_tenancy: "ending", general: "general", fees: "fees", repairs: "repairs", utilities: "utilities", pets: "general" };

const rows = corpus.sections.map((s) => {
  const inst = corpus.instruments.find((i) => i.id === s.instrumentId)!;
  const rules = rulesBySection.get(s.id) ?? [];
  const a = ann.sections[s.id];
  const d = ann.instrumentDefaults[s.instrumentId];
  let status: Status;
  let why: string;
  let topic = a?.topic ?? d?.topic ?? "";
  if (inst.scopeRole === "historical") {
    status = "excluded";
    why = d?.why ?? "Historical; not retrieved.";
  } else if (s.repealed) {
    status = "excluded";
    why = "Repealed provision.";
  } else if (rules.some((r) => r.status === "active")) {
    status = "deterministic";
    why = `Automated check(s): ${rules.filter((r) => r.status === "active").map((r) => `${r.id} ${r.title}`).join("; ")}.`;
  } else if (rules.length) {
    status = "research";
    why = `Research result(s) when matched: ${rules.map((r) => `${r.id} ${r.title}`).join("; ")}.`;
  } else if (a) {
    status = a.status;
    why = a.why;
  } else if (d) {
    status = d.status;
    why = d.why;
  } else {
    status = "indexed";
    why = inst.scopeRole === "core" ? "Indexed and retrievable as context; no rule." : `Indexed (${inst.scopeRole} instrument); no rule.`;
  }
  if (!topic && rules.length) topic = RULE_TOPIC[RULES.find((r) => r.id === rules[0].id)!.category] ?? "general";
  if (!topic) topic = "general";
  return { id: s.id, instrumentId: s.instrumentId, section: s.section, heading: s.heading, part: s.part ?? "", status, topic, rules: rules.map((r) => r.id), why, provisions: s.provisionIds.length };
});

const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
const STATUSES: Status[] = ["deterministic", "research", "pending", "indexed", "excluded"];
const byInstrument = corpus.instruments.map((i) => ({
  id: i.id,
  title: i.title,
  citation: i.citation,
  currentAsOf: i.currentAsOf,
  sections: count((r) => r.instrumentId === i.id),
  ...(Object.fromEntries(STATUSES.map((st) => [st, count((r) => r.instrumentId === i.id && r.status === st)])) as Record<Status, number>),
}));
const byTopic = Object.entries(ann.topics).map(([k, title]) => ({
  topic: k,
  title,
  ...(Object.fromEntries(STATUSES.map((st) => [st, count((r) => r.topic === k && r.status === st)])) as Record<Status, number>),
}));

const out = {
  generatedBy: "scripts/coverage-matrix.ts",
  corpusVersion: corpus.corpusVersion,
  annotationsReview: "PENDING owner review; not reviewed by a lawyer",
  totals: { sections: rows.length, provisions: corpus.provisions.length, ...Object.fromEntries(STATUSES.map((st) => [st, count((r) => r.status === st)])) },
  byInstrument,
  byTopic,
  topicsWithoutAuthority: ann.topicsWithoutAuthority,
  needsQualifiedReview: ann.needsQualifiedReview,
  excludedSources: corpus.excluded,
  rows,
};
writeFileSync(join(ROOT, "src", "data", "coverage.json"), JSON.stringify(out, null, 1) + "\n");

const md: string[] = [
  "# Coverage matrix",
  "",
  `Generated by \`npm run coverage:build\` from the verified index (${corpus.corpusVersion}), the rule catalog and \`corpus/coverage-annotations.json\`. Annotations are **pending owner review** and were **not reviewed by a lawyer**.`,
  "",
  "Status: **deterministic** = an automated rule check relies on it · **research** = shown as *Worth researching* when matched, never concluded · **pending** = a lease-term topic that should get a rule · **indexed** = verified text available as retrieval context, no rule · **excluded** = not retrieved (reason given).",
  "",
  `Totals: ${rows.length} sections, ${corpus.provisions.length} provisions · ${STATUSES.map((st) => `${st} ${out.totals[st as keyof typeof out.totals]}`).join(" · ")}`,
  "",
  "## By instrument",
  "",
  "| Instrument | Current as of | Sections | Deterministic | Research | Pending | Indexed | Excluded |",
  "|---|---|---|---|---|---|---|---|",
  ...byInstrument.map((b) => `| ${b.title} (${b.citation}) | ${b.currentAsOf} | ${b.sections} | ${b.deterministic} | ${b.research} | ${b.pending} | ${b.indexed} | ${b.excluded} |`),
  "",
  "## Priority topics",
  "",
  "| Topic | Deterministic | Research | Pending | Indexed |",
  "|---|---|---|---|---|",
  ...byTopic.map((t) => `| ${t.title} | ${t.deterministic} | ${t.research} | ${t.pending} | ${t.indexed} |`),
  "",
  "## Topics with no current authority (never concluded)",
  "",
  ...ann.topicsWithoutAuthority.map((t) => `- **${t.item}**: ${t.why}`),
  "",
  "## Where case law, facts or qualified review are needed",
  "",
  ...ann.needsQualifiedReview.map((x) => `- ${x}`),
  "",
  "## Sources not indexed",
  "",
  ...corpus.excluded.map((e) => `- **${e.title}**: ${e.reason}`),
  "",
  "## Every section",
  "",
  "| Section | Heading | Status | Topic | Why |",
  "|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.id.replace("-s", " s. ")} | ${r.heading || "—"} | ${r.status} | ${ann.topics[r.topic] ?? r.topic} | ${r.why.replace(/\|/g, "/")} |`),
  "",
];
writeFileSync(join(ROOT, "docs", "COVERAGE_MATRIX.md"), md.join("\n"));
console.log(`Coverage: ${rows.length} sections ·`, STATUSES.map((st) => `${st} ${out.totals[st as keyof typeof out.totals]}`).join(" · "));
