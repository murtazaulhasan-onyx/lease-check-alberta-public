/**
 * Generates docs/RULE_CATALOG.md from the code (single source of truth) for owner review.
 *   npm run docs:rules
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUTHORITIES, AUTHORITY_BY_ID, citationFor, CORPUS_VERSION, INSTRUMENTS } from "../src/lib/law/authorities";
import { RULES, RULESET_VERSION } from "../src/lib/law/rules";

const L: string[] = [
  "# Rule catalog (generated)",
  "",
  `Rule set \`${RULESET_VERSION}\` · corpus \`${CORPUS_VERSION}\` · generated from \`src/lib/law/\` by \`npm run docs:rules\`. Do not edit by hand.`,
  "",
  "**Review status: PENDING owner review. Not reviewed by a lawyer.** Tick each box after checking the rule against the linked official text.",
  "",
  "## Automated rules",
  "",
];
for (const r of RULES.filter((x) => x.status === "active")) {
  L.push(`### ${r.id}: ${r.title}`, "");
  L.push(`- [ ] Owner reviewed`);
  L.push(`- **Condition assessed:** ${r.condition}`);
  L.push(`- **Applies when:** ${r.appliesWhen}`);
  L.push(`- **Trigger facts:** ${r.triggerFacts.join(", ")} · **Required facts:** ${r.requiredFacts.join(", ")}`);
  L.push(`- **Exceptions:** ${r.exceptions.length ? r.exceptions.join(" ") : "none recorded"}`);
  L.push(`- **Missing facts:** ${r.missingFactTreatment}`);
  L.push(`- **Authorities:** ${r.authorityIds.map((id) => `${citationFor(id)} (\`${id}\`)`).join("; ")} · primary \`${r.primaryAuthorityId}\``);
  L.push(`- **Tests:** ${r.tests.join(", ")}`, "");
}
L.push("## Research leads (never produce a conclusion)", "");
for (const r of RULES.filter((x) => x.status === "research_lead")) {
  L.push(`- **${r.id}: ${r.title}.** ${r.condition} Authorities: ${r.authorityIds.map((id) => citationFor(id)).join("; ") || "none verified"}.`);
}
L.push("", "## Source corpus", "");
for (const inst of Object.values(INSTRUMENTS)) {
  L.push(`### ${inst.title} (${inst.citation}) [${inst.kind}]`, "");
  L.push(`- URL: ${inst.url}`);
  L.push(`- Current as of: ${inst.currentAsOf ?? "not stated"} · checked ${inst.checked}${inst.attribution ? ` · ${inst.attribution}` : ""}`);
  if (inst.note) L.push(`- Note: ${inst.note}`);
  for (const a of AUTHORITIES.filter((x) => x.instrumentId === inst.id)) {
    L.push(`- \`${a.id}\` ${AUTHORITY_BY_ID[a.id].section}, ${a.heading}`);
    for (const e of a.excerpt) L.push(`  - > ${e}`);
  }
  L.push("");
}
L.push(
  "## Reproduction terms",
  "",
  "Alberta King's Printer permits reproduction of Alberta statutes and regulations without permission or charge, provided due diligence is exercised to ensure accuracy (https://kings-printer.alberta.ca/copyright.cfm, checked 2026-11-19). The official Statutes and Regulations should be consulted for all purposes of interpreting and applying the law. CPLEA guidance is linked and summarized, not reproduced.",
);
writeFileSync(join(__dirname, "..", "docs", "RULE_CATALOG.md"), L.join("\n") + "\n");
console.log("wrote docs/RULE_CATALOG.md");
