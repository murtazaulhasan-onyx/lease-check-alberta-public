/**
 * Landlord letter: built only from validated "Potential conflict" findings the user selected.
 * Quotes come from the confirmed lease text; legal references come from the verified corpus.
 * Personal details are placeholders the renter fills in. The renter reviews and sends it.
 */
import { partialDisclosure } from "./approval";
import { AUTHORITY_BY_ID, citationFor, INSTRUMENTS } from "./law/authorities";
import { RULE_BY_ID } from "./law/rules";
import type { Finding } from "./types";

export const LETTER_PLACEHOLDERS = ["[Your name]", "[Landlord or property manager name]", "[Rental address]", "[Date]", "[Your contact information]"] as const;

export function buildLetter(findings: Finding[], pages?: { reviewed: number[]; total: number }): string {
  const partial = partialDisclosure(pages);
  const items = findings.filter((f) => f.label === "potential_conflict" && RULE_BY_ID[f.ruleId]?.status === "active");
  if (!items.length) return "";
  const points = items.map((f, i) => {
    const rule = RULE_BY_ID[f.ruleId];
    const legal = f.authorityIds.filter((id) => INSTRUMENTS[AUTHORITY_BY_ID[id]?.instrumentId]?.kind !== "guidance");
    const cites = legal.map((id) => citationFor(id).replace(/^RTA/, "the Residential Tenancies Act,")).join("; ");
    const quote = f.evidence[0]?.quote ?? "";
    return [
      `${i + 1}. Clause ${f.clauseRef} (page ${f.page}): "${quote}"`,
      `   My understanding is that ${cites || "Alberta's residential tenancy law"} provides: ${rule.condition.replace(/^[^:]+:\s*/, "")}`,
      `   Could you explain how this clause is intended to work, or revise the wording so it is consistent with the Act?`,
    ].join("\n");
  });
  return [
    "[Date]",
    "",
    "[Landlord or property manager name]",
    "Re: Proposed residential tenancy agreement for [Rental address]",
    "",
    "Dear [Landlord or property manager name],",
    "",
    "Thank you for sending the lease. Before I sign, I would like to ask about a few clauses. I may be misreading them, so I would appreciate an explanation or revised wording.",
    "",
    ...points.flatMap((p) => [p, ""]),
    ...(partial ? [`Note: these questions cover part of the lease only. ${partial}`, ""] : []),
    "I understand that the Residential Tenancies Act applies to this tenancy and prevails over conflicting terms (section 3). I'm happy to discuss.",
    "",
    "Sincerely,",
    "[Your name]",
    "[Your contact information]",
    "",
    "---",
    "Prepared with Lease Check for Alberta Renters (legal information, not legal advice). Please review and edit before sending.",
  ].join("\n");
}
