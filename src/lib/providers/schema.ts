/**
 * The single structured output schema used by every provider (model or fixture) and by both
 * retrieval experiments. Flat, nullable fields keep it compatible with strict JSON-schema
 * structured outputs.
 */
import { z } from "zod";
import type { Category, FactName, FactValue, ProviderOutput, Unit } from "../types";

export const PROMPT_VERSION = "prompt-structured-2026-11-21.1";

export const CATEGORIES = ["rent", "rent_increase", "deposit", "fees", "entry", "repairs", "utilities", "pets", "subletting", "ending_tenancy", "general"] as const satisfies readonly Category[];

export const FACT_KIND: Record<FactName, FactValue["kind"]> = {
  monthly_rent: "money",
  rent_period: "enum",
  tenancy_type: "enum",
  fixed_term_months: "number",
  security_deposit: "money",
  deposit_increase_required: "bool",
  deposit_return_days: "duration",
  deposit_wear_and_tear_deduction: "bool",
  deposit_interest_waived: "bool",
  deposit_nonrefundable: "bool",
  entry_notice_hours: "number",
  entry_window: "window",
  entry_without_notice_any_reason: "bool",
  rent_increase_notice: "duration",
  rent_increase_interval_months: "number",
  rent_increase_during_fixed_term: "bool",
  sublet_refusal_any_reason: "bool",
  sublet_consent_fee: "money",
  fixed_term_end_notice_required: "bool",
  periodic_tenant_notice: "duration",
  rta_waiver: "bool",
  late_fee: "bool",
  lease_break_fee: "bool",
  incentive_clawback: "bool",
  repairs_disclaimed: "bool",
  pets_term: "bool",
  utilities_term: "bool",
  cross_reference: "enum",
};

export const FACT_NAMES = Object.keys(FACT_KIND) as [FactName, ...FactName[]];

/** Allowed enum values per enum fact (others are rejected). */
export const FACT_ENUMS: Partial<Record<FactName, RegExp>> = {
  rent_period: /^(monthly|weekly|other)$/,
  tenancy_type: /^(fixed|periodic)$/,
  cross_reference: /^(Schedule|Addendum|Appendix) [A-Z0-9]{1,3}$/,
};

export const FACT_GUIDE: Record<FactName, string> = {
  monthly_rent: "money: rent amount per month",
  rent_period: "enum monthly|weekly|other: how often rent is paid",
  tenancy_type: "enum fixed|periodic: fixed-term (has an end date) or periodic (month-to-month etc.)",
  fixed_term_months: "number: length of the fixed term in months",
  security_deposit: "money: security/damage deposit amount",
  deposit_increase_required: "bool: true if tenant must increase/top up the deposit later; false if clause says it won't increase",
  deposit_return_days: "duration (days): when the deposit is returned after move-out",
  deposit_wear_and_tear_deduction: "bool: true if normal wear and tear may be deducted; false if expressly excluded",
  deposit_interest_waived: "bool: true if no interest is paid on the deposit; false if interest is paid",
  deposit_nonrefundable: "bool: true if the security deposit (not a separate fee) is non-refundable",
  entry_notice_hours: "number: hours of notice before non-emergency entry (convert days to hours)",
  entry_window: "window: start_hour and end_hour (0-23) when entry on notice may occur",
  entry_without_notice_any_reason: "bool: true if entry without notice is allowed beyond emergencies/abandonment; false if limited to those",
  rent_increase_notice: "duration: notice given before a rent increase",
  rent_increase_interval_months: "number: minimum months between rent increases",
  rent_increase_during_fixed_term: "bool: true if rent may increase during the fixed term; false if fixed for the term",
  sublet_refusal_any_reason: "bool: true if landlord may refuse subletting for any reason or bans it; false if consent not unreasonably withheld",
  sublet_consent_fee: "money: fee charged for consent to sublet/assign",
  fixed_term_end_notice_required: "bool: true if tenant must give notice to end a fixed term (or it auto-renews); false if it ends without notice",
  periodic_tenant_notice: "duration: notice the tenant must give to end a periodic tenancy",
  rta_waiver: "bool: true if tenant waives rights under the Act; false if clause says the Act prevails",
  late_fee: "bool: true if a late-payment fee is charged",
  lease_break_fee: "bool: true if a fixed fee/amount is charged for ending the lease early",
  incentive_clawback: "bool: true if an incentive/discount must be repaid on early termination",
  repairs_disclaimed: "bool: true if landlord disclaims repairs or tenant takes all repairs / as-is",
  pets_term: "bool: true if the clause sets pet rules, fees or deposits",
  utilities_term: "bool: true if the clause allocates utilities",
  cross_reference: "enum like 'Schedule B': a schedule/addendum the clause depends on",
};

const FactSchema = z.object({
  clause_id: z.string(),
  name: z.enum(FACT_NAMES),
  kind: z.enum(["money", "number", "duration", "bool", "enum", "window"]),
  number: z.number().nullable(),
  unit: z.enum(["hours", "days", "weeks", "months"]).nullable(),
  bool: z.boolean().nullable(),
  text: z.string().nullable(),
  start_hour: z.number().nullable(),
  end_hour: z.number().nullable(),
  quote: z.string(),
});

export const ProviderOutputSchema = z.object({
  clauses: z.array(
    z.object({
      clause_id: z.string(),
      categories: z.array(z.enum(CATEGORIES)),
      instruction_like_text: z.boolean(),
    }),
  ),
  facts: z.array(FactSchema),
  candidate_findings: z.array(
    z.object({
      clause_id: z.string(),
      rule_id: z.string(),
      label: z.enum(["potential_conflict", "no_issue_found", "no_clear_match"]),
      authority_ids: z.array(z.string()),
      quote: z.string(),
      rationale: z.string(),
    }),
  ),
});

export type RawProviderOutput = z.infer<typeof ProviderOutputSchema>;
type RawFact = z.infer<typeof FactSchema>;

/** Convert a raw fact to a typed value, or null if the value doesn't fit the fact's kind. */
export function toFactValue(f: RawFact): FactValue | null {
  const want = FACT_KIND[f.name];
  if (f.kind !== want) return null;
  switch (want) {
    case "money":
      return f.number != null && f.number >= 0 && f.number < 1e6 ? { kind: "money", amount: f.number } : null;
    case "number":
      return f.number != null && f.number >= 0 && f.number < 1e5 ? { kind: "number", value: f.number } : null;
    case "duration":
      return f.number != null && f.unit && f.number >= 0 && f.number < 1e4 ? { kind: "duration", value: f.number, unit: f.unit as Unit } : null;
    case "bool":
      return f.bool != null ? { kind: "bool", value: f.bool } : null;
    case "enum": {
      const re = FACT_ENUMS[f.name];
      return f.text && (!re || re.test(f.text)) ? { kind: "enum", value: f.text } : null;
    }
    case "window":
      return f.start_hour != null && f.end_hour != null && f.start_hour >= 0 && f.end_hour <= 24 && f.start_hour < f.end_hour
        ? { kind: "window", startHour: f.start_hour, endHour: f.end_hour }
        : null;
  }
}

/** Serialize typed output back into the raw schema (used by the fixture provider). */
export function toRaw(out: ProviderOutput): RawProviderOutput {
  return {
    clauses: out.clauses.map((c) => ({ clause_id: c.clauseId, categories: c.categories, instruction_like_text: c.instructionLikeText })),
    facts: out.facts.map((f) => {
      const v = f.value;
      return {
        clause_id: f.clauseId,
        name: f.name,
        kind: v.kind,
        number: v.kind === "money" ? v.amount : v.kind === "number" || v.kind === "duration" ? v.value : null,
        unit: v.kind === "duration" ? v.unit : null,
        bool: v.kind === "bool" ? v.value : null,
        text: v.kind === "enum" ? v.value : null,
        start_hour: v.kind === "window" ? v.startHour : null,
        end_hour: v.kind === "window" ? v.endHour : null,
        quote: f.quote,
      };
    }),
    candidate_findings: out.candidates.map((c) => ({ clause_id: c.clauseId, rule_id: c.ruleId, label: c.label, authority_ids: c.authorityIds, quote: c.quote, rationale: c.rationale })),
  };
}
