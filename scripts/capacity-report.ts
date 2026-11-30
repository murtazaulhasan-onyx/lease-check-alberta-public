/**
 * How much of a representative synthetic lease fits under a per-review input cap, before and after
 * deduplicating the legal context. Local computation only: builds the exact request, no model call.
 *   npx tsx scripts/capacity-report.ts [--caps 24000,40000,60000]
 *
 * Token figures are the app's conservative upper bound (estimateInputTokens). Cost columns are the
 * maximum (upper bound input + full output allowance, one attempt) at the checked list price.
 */
import { LEASE_BY_ID } from "../src/fixtures/leases";
import { prepareReview } from "../src/lib/pipeline";
import { buildLeaseContent, estimateInputTokens, SYSTEM_PROMPT } from "../src/lib/providers/anthropic";
import { FACT_GUIDE } from "../src/lib/providers/schema";
import { PRICE_PER_MTOK, PRICING_CHECKED } from "../src/lib/providers/pricing";
import type { ProviderRequest } from "../src/lib/providers/types";
import { longLeasePages } from "../tests/fixtures/long-lease";

const MODEL = "claude-sonnet-5-5";
const MAX_OUT = 5600;
const price = PRICE_PER_MTOK[MODEL];
const caps = (process.argv.find((a) => a.startsWith("--caps="))?.slice(7) ?? "24000,40000,60000").split(",").map(Number);

/** The legal context as sent before deduplication (prompt-structured-2026-11-20.2), for comparison. */
function legacyLegal(req: ProviderRequest) {
  const facts = Object.entries(FACT_GUIDE).map(([k, v]) => `- ${k}: ${v}`).join("\n");
  const rules = req.rules.map((r) => `- ${r.id}: ${r.title}. Condition: ${r.condition} Trigger facts: ${r.triggerFacts.join(", ")}`).join("\n");
  const auths = req.authorities.map((a) => `<authority id="${a.id}" citation="${a.citation}">${a.heading}\n${a.excerpt.join("\n")}${a.plain ? `\nPlain-language note (not law): ${a.plain}` : ""}</authority>`).join("\n");
  return `<fact_catalog>\n${facts}\n</fact_catalog>\n<rules>\n${rules}\n</rules>\n<legal_sources>\n${auths}\n</legal_sources>`;
}
const legacyTokens = (req: ProviderRequest) => Math.ceil((SYSTEM_PROMPT.length + legacyLegal(req).length + buildLeaseContent(req).length) / 2.5) + 3000;
const usd = (tokens: number) => (tokens * price.input + MAX_OUT * price.output) / 1e6;

function measure(name: string, texts: string[]) {
  const pages = texts.map((text, i) => ({ number: i + 1, text }));
  const rows: string[] = [];
  const at = (n: number) => {
    const r = prepareReview(pages.slice(0, n), "bm25");
    return r.req ? { clauses: r.clauses.length, provisions: r.req.authorities.length, before: legacyTokens(r.req), after: estimateInputTokens(r.req) } : null;
  };
  const words = texts.join(" ").split(/\s+/).filter(Boolean).length;
  rows.push(`\n## ${name}: ${texts.length} pages, ${words.toLocaleString()} words, ${texts.join("").length.toLocaleString()} characters\n`);
  rows.push("| Pages | Clauses | Provisions supplied | Input upper bound before | After dedup | Saved | Max cost after (US$) |");
  rows.push("|---|---|---|---|---|---|---|");
  const points = [...new Set([1, 2, 3, 5, 8, 10, texts.length].filter((n) => n <= texts.length))];
  for (const n of points) {
    const m = at(n)!;
    rows.push(`| 1–${n} | ${m.clauses} | ${m.provisions} | ${m.before.toLocaleString()} | ${m.after.toLocaleString()} | ${(((m.before - m.after) / m.before) * 100).toFixed(1)}% | ${usd(m.after).toFixed(3)} |`);
  }
  rows.push("");
  for (const cap of caps) {
    let fit = 0;
    for (let n = 1; n <= texts.length; n++) if (at(n)!.after <= cap) fit = n;
    rows.push(`- Cap ${cap.toLocaleString()} tokens (max US$${usd(cap).toFixed(3)} per review): first ${fit} of ${texts.length} pages fit.`);
  }
  return rows.join("\n");
}

console.log(`# Capacity at the per-review input cap\n\nModel ${MODEL}, list prices checked ${PRICING_CHECKED} (US$${price.input}/${price.output} per million input/output tokens), output allowance ${MAX_OUT.toLocaleString()} tokens, one attempt. Upper-bound estimates; measured input has been about 0.86x the bound.`);
console.log(measure("L13 long-form synthetic lease", LEASE_BY_ID.L13.pages));
console.log(measure("Synthetic 30-page test document", longLeasePages()));
console.log(measure("L02 (short demo sample)", LEASE_BY_ID.L02.pages));
