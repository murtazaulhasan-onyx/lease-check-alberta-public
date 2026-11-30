import "server-only";
/**
 * Data for the landing-page lease preview: the app's own rule checks (fixture mode) run on
 * synthetic lease L03, reduced to a few clauses. Nothing is hand-written: findings, quotes and the
 * law come from the pipeline and the verified index, so the preview can't drift from the product.
 */
import { LEASE_BY_ID } from "../fixtures/leases";
import { AUTHORITY_BY_ID, citationFor, INSTRUMENTS, provisionLabel } from "./law/authorities";
import { PROVISION_TEXT } from "./law/excerpts.generated";
import { RULE_BY_ID } from "./law/rules";
import { runReview } from "./pipeline";
import { createFixtureProvider } from "./providers/fixture";
import { locateSpan } from "./segment";
import { LABEL_TEXT, type Label } from "./types";

export interface PreviewFinding {
  key: string;
  label: Label;
  labelText: string;
  ruleTitle: string;
  explanation: string;
  condition: string;
  quote: string;
  law: { citation: string; heading: string; provision: string; text: string; url: string; currentAsOf?: string };
}
export interface PreviewClause {
  ref: string;
  parts: { text: string; findingKey?: string; label?: Label }[];
}
export interface PreviewData {
  sampleId: string;
  title: string;
  header: string[];
  clauses: PreviewClause[];
  findings: PreviewFinding[];
}

const SAMPLE = "L03";
const CLAUSES = ["2", "3", "4", "5"];

function lawFor(ruleId: string) {
  const rule = RULE_BY_ID[ruleId];
  const card = AUTHORITY_BY_ID[rule.primaryAuthorityId];
  const inst = INSTRUMENTS[card.instrumentId];
  const pid = rule.requiredProvisions?.[0] ?? card.provisions[0];
  const parent = pid.replace(/\([^()]*\)$/, "");
  const lead = parent !== pid && PROVISION_TEXT[parent] ? `${PROVISION_TEXT[parent]} … ` : "";
  const label = pid.match(/\(([^()]*)\)$/)?.[1];
  return {
    citation: citationFor(card.id),
    heading: card.heading,
    provision: provisionLabel(pid),
    text: `${lead}${lead && label ? `(${label}) ` : ""}${PROVISION_TEXT[pid] ?? card.excerpt[0]}`,
    url: inst.url,
    currentAsOf: inst.currentAsOf,
  };
}

let cached: Promise<PreviewData> | null = null;

export function previewData(): Promise<PreviewData> {
  cached ??= (async () => {
    const lease = LEASE_BY_ID[SAMPLE];
    const r = await runReview(lease.pages.map((text, i) => ({ number: i + 1, text })), { provider: createFixtureProvider() });
    const findings: PreviewFinding[] = [];
    const clauses: PreviewClause[] = [];
    for (const ref of CLAUSES) {
      const c = r.clauses.find((x) => x.ref === ref)!;
      const fs = r.findings.filter((f) => f.clauseId === c.id && (f.label === "potential_conflict" || f.label === "no_issue_found"));
      const spans = fs
        .map((f) => ({ f, span: locateSpan(c.text, f.evidence[0]?.quote ?? "") }))
        .filter((x): x is { f: (typeof fs)[number]; span: { start: number; end: number } } => !!x.span)
        .sort((a, b) => a.span.start - b.span.start);
      const parts: PreviewClause["parts"] = [];
      let pos = 0;
      for (const { f, span } of spans) {
        if (span.start < pos) continue; // overlapping evidence: keep the first
        if (span.start > pos) parts.push({ text: c.text.slice(pos, span.start) });
        const key = `${ref}-${f.ruleId}`;
        parts.push({ text: c.text.slice(span.start, span.end), findingKey: key, label: f.label });
        findings.push({
          key,
          label: f.label,
          labelText: LABEL_TEXT[f.label],
          ruleTitle: f.ruleTitle,
          explanation: f.explanation,
          condition: f.conditionAssessed,
          quote: c.text.slice(span.start, span.end),
          law: lawFor(f.ruleId),
        });
        pos = span.end;
      }
      if (pos < c.text.length) parts.push({ text: c.text.slice(pos) });
      clauses.push({ ref, parts });
    }
    return {
      sampleId: SAMPLE,
      title: lease.title,
      header: ["Residential Tenancy Agreement", "Synthetic sample · not a real lease", "Edmonton, Alberta"],
      clauses,
      findings,
    };
  })();
  return cached;
}
