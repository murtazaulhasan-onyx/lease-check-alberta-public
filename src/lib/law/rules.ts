/**
 * Versioned rule catalog.
 *
 * Each active rule is a deterministic check over validated facts extracted from the
 * user-confirmed lease text. Rules marked "research_lead" never produce a conclusion: matching
 * clauses are surfaced as "No clear match" with an explanation and links.
 *
 * STATUS: authority text verified against King's Printer consolidations on 2026-11-19 by the
 * developer workflow. PENDING review by the project owner. Not reviewed by a lawyer.
 */
import type { Category, Fact, FactName, Label } from "../types";

export const RULESET_VERSION = "rules-2026-11-20.1";

export type FactResolution =
  | { status: "single"; fact: Fact }
  | { status: "conflicting"; facts: Fact[] }
  | { status: "missing" };

export interface RuleContext {
  get(name: FactName): FactResolution;
  /** The fact on the anchor clause that triggered this rule. */
  trigger: Fact;
}

export interface RuleOutcome {
  label: Label;
  explanation: string;
  missing?: string[];
  /** Additional supporting facts (from other clauses) used in the decision. */
  support?: Fact[];
}

export interface Rule {
  id: string;
  title: string;
  category: Category;
  status: "active" | "research_lead";
  authorityIds: string[];
  /** The authority card shown with the result. */
  primaryAuthorityId: string;
  /**
   * Provision IDs (verified index) the condition actually relies on. A conclusion needs at least
   * one of them retrieved for the clause: retrieving another subsection of the same section is not
   * enough (found by the live L02 smoke test: s. 43(2) retrieved, s. 43(1) needed).
   */
  requiredProvisions?: string[];
  /** Facts whose presence on a clause makes this rule relevant to that clause. */
  triggerFacts: FactName[];
  /** Facts the check may need from anywhere in the lease. */
  requiredFacts: FactName[];
  /** Applicable facts and conditions in plain words. */
  appliesWhen: string;
  /** The exact rule and condition assessed (shown next to the label). */
  condition: string;
  exceptions: string[];
  missingFactTreatment: string;
  /** Automated tests that exercise this rule (kept in sync by tests/rules-coverage.test.ts). */
  tests: string[];
  evaluate?: (ctx: RuleContext) => RuleOutcome;
}

const money = (f: Fact) => (f.value.kind === "money" ? f.value.amount : NaN);
const bool = (f: Fact) => (f.value.kind === "bool" ? f.value.value : undefined);
const num = (f: Fact) => (f.value.kind === "number" ? f.value.value : f.value.kind === "duration" ? f.value.value : NaN);
const enumv = (f: Fact) => (f.value.kind === "enum" ? f.value.value : undefined);
const fmt$ = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

function need(ctx: RuleContext, names: FactName[]): { facts: Partial<Record<FactName, Fact>>; missing: string[]; conflicting: string[] } {
  const facts: Partial<Record<FactName, Fact>> = {};
  const missing: string[] = [];
  const conflicting: string[] = [];
  for (const n of names) {
    const r = ctx.get(n);
    if (r.status === "single") facts[n] = r.fact;
    else if (r.status === "missing") missing.push(FACT_LABEL[n]);
    else conflicting.push(FACT_LABEL[n]);
  }
  return { facts, missing, conflicting };
}

function unresolved(missing: string[], conflicting: string[]): RuleOutcome | null {
  if (conflicting.length)
    return {
      label: "no_clear_match",
      explanation: `The lease gives different values for ${conflicting.join(", ")}, and no clause clearly says which one applies.`,
      missing: conflicting.map((c) => `${c} (conflicting values)`),
    };
  if (missing.length)
    return {
      label: "no_clear_match",
      explanation: `This check needs ${missing.join(" and ")}, which we couldn't find in the confirmed text.`,
      missing,
    };
  return null;
}

export const FACT_LABEL: Record<FactName, string> = {
  monthly_rent: "the monthly rent",
  rent_period: "how often rent is paid",
  tenancy_type: "whether the tenancy is fixed-term or periodic",
  fixed_term_months: "the length of the fixed term",
  security_deposit: "the security deposit amount",
  deposit_increase_required: "a requirement to increase the deposit",
  deposit_return_days: "the deposit return timeline",
  deposit_wear_and_tear_deduction: "deductions for normal wear and tear",
  deposit_interest_waived: "interest on the deposit",
  deposit_nonrefundable: "whether the deposit is refundable",
  entry_notice_hours: "the entry notice period",
  entry_window: "the hours when entry is allowed",
  entry_without_notice_any_reason: "entry without notice",
  rent_increase_notice: "the rent increase notice period",
  rent_increase_interval_months: "how often rent can be increased",
  rent_increase_during_fixed_term: "rent increases during the fixed term",
  sublet_refusal_any_reason: "the landlord's grounds for refusing a sublet",
  sublet_consent_fee: "a fee for sublet consent",
  fixed_term_end_notice_required: "notice to end a fixed term",
  periodic_tenant_notice: "the tenant's notice to end a periodic tenancy",
  rta_waiver: "a waiver of rights under the Act",
  late_fee: "a late-payment fee",
  lease_break_fee: "a lease-break fee",
  incentive_clawback: "repayment of a move-in incentive",
  repairs_disclaimed: "the landlord's repair obligations",
  pets_term: "a pet term",
  utilities_term: "a utilities term",
  cross_reference: "a referenced schedule or clause",
};

/** Boolean-prohibition rule helper: conflict when the prohibited wording is present (true),
 * no issue when the clause expressly uses the lawful alternative (false). */
function boolRule(
  name: FactName,
  conflictText: string,
  okText: string,
): (ctx: RuleContext) => RuleOutcome {
  return (ctx) => {
    const v = bool(ctx.trigger);
    if (v === undefined) return { label: "no_clear_match", explanation: `We couldn't tell whether the clause addresses ${FACT_LABEL[name]}.`, missing: [FACT_LABEL[name]] };
    return v ? { label: "potential_conflict", explanation: conflictText } : { label: "no_issue_found", explanation: okText };
  };
}

export const RULES: Rule[] = [
  {
    id: "DEP-001",
    title: "Security deposit no more than one month's rent",
    category: "deposit",
    status: "active",
    authorityIds: ["RTA-s43", "CPLEA-deposits"],
    primaryAuthorityId: "RTA-s43",
    requiredProvisions: ["RTA-s43(1)"],
    triggerFacts: ["security_deposit"],
    requiredFacts: ["security_deposit", "monthly_rent"],
    appliesWhen: "The lease states a security deposit amount and a monthly rent.",
    condition: "RTA s. 43(1): the security deposit must not be greater than one month's rent.",
    exceptions: [],
    missingFactTreatment: "If rent is not monthly or the rent amount is missing, return No clear match.",
    tests: ["golden:L01", "golden:L02", "golden:L03", "unit:DEP-001"],
    evaluate(ctx) {
      const { facts, missing, conflicting } = need(ctx, ["security_deposit", "monthly_rent"]);
      const u = unresolved(missing, conflicting);
      if (u) return u;
      const period = ctx.get("rent_period");
      if (period.status === "single" && enumv(period.fact) !== "monthly")
        return { label: "no_clear_match", explanation: "Rent is not paid monthly, so we can't compare the deposit to one month's rent automatically.", missing: ["a monthly rent amount"] };
      const d = money(facts.security_deposit!);
      const r = money(facts.monthly_rent!);
      const support = [facts.monthly_rent!];
      return d > r
        ? { label: "potential_conflict", explanation: `The deposit (${fmt$(d)}) is greater than one month's rent (${fmt$(r)}).`, support }
        : { label: "no_issue_found", explanation: `The deposit (${fmt$(d)}) is not greater than one month's rent (${fmt$(r)}).`, support };
    },
  },
  {
    id: "DEP-002",
    title: "No required increase to the security deposit",
    category: "deposit",
    status: "active",
    authorityIds: ["RTA-s43"],
    primaryAuthorityId: "RTA-s43",
    requiredProvisions: ["RTA-s43(2)"],
    triggerFacts: ["deposit_increase_required"],
    requiredFacts: ["deposit_increase_required"],
    appliesWhen: "A clause requires the tenant to pay more toward the security deposit after it is first paid.",
    condition: "RTA s. 43(2): a landlord must not require a tenant to pay an increase in a security deposit.",
    exceptions: ["A new, separate tenancy agreement is outside this check."],
    missingFactTreatment: "Only evaluated when a clause addresses deposit top-ups.",
    tests: ["golden:L04", "unit:DEP-002"],
    evaluate: boolRule("deposit_increase_required", "The clause requires the tenant to increase or top up the security deposit.", "The clause states the deposit will not be increased."),
  },
  {
    id: "DEP-003",
    title: "Deposit returned (or accounted for) within 10 days",
    category: "deposit",
    status: "active",
    authorityIds: ["RTA-s46", "CPLEA-deposits"],
    primaryAuthorityId: "RTA-s46",
    requiredProvisions: ["RTA-s46(2)"],
    triggerFacts: ["deposit_return_days"],
    requiredFacts: ["deposit_return_days"],
    appliesWhen: "A clause states when the deposit (or a statement of deductions) will be returned after move-out.",
    condition: "RTA s. 46(2): within 10 days after the tenant gives up possession, the landlord must return the deposit or the balance with a statement of account (or an estimate, with a final statement within 30 days).",
    exceptions: ["A final statement may follow within 30 days when an estimated statement and balance were delivered within 10 days."],
    missingFactTreatment: "Only evaluated when a timeline is stated.",
    tests: ["golden:L01", "golden:L05", "unit:DEP-003"],
    evaluate(ctx) {
      const days = num(ctx.trigger);
      if (!Number.isFinite(days)) return { label: "no_clear_match", explanation: "We couldn't read the return timeline.", missing: [FACT_LABEL.deposit_return_days] };
      return days > 10
        ? { label: "potential_conflict", explanation: `The clause allows ${days} days to return the deposit, longer than the 10 days in s. 46(2).` }
        : { label: "no_issue_found", explanation: `The clause returns the deposit within ${days} days.` };
    },
  },
  {
    id: "DEP-004",
    title: "No deductions for normal wear and tear",
    category: "deposit",
    status: "active",
    authorityIds: ["RTA-s46"],
    primaryAuthorityId: "RTA-s46",
    requiredProvisions: ["RTA-s46(5)"],
    triggerFacts: ["deposit_wear_and_tear_deduction"],
    requiredFacts: ["deposit_wear_and_tear_deduction"],
    appliesWhen: "A clause says what can be deducted from the deposit, including wear and tear.",
    condition: "RTA s. 46(5): no deduction may be made from a security deposit for normal wear and tear.",
    exceptions: ["Deductions for damage beyond normal wear and tear are allowed if inspection reports were completed (s. 46(6))."],
    missingFactTreatment: "Only evaluated when a clause addresses wear and tear.",
    tests: ["golden:L05", "unit:DEP-004"],
    evaluate: boolRule("deposit_wear_and_tear_deduction", "The clause allows deductions from the deposit for normal wear and tear.", "The clause excludes normal wear and tear from deductions."),
  },
  {
    id: "DEP-005",
    title: "Interest paid on the security deposit",
    category: "deposit",
    status: "active",
    authorityIds: ["RTA-s45", "REG190-s2"],
    primaryAuthorityId: "RTA-s45",
    requiredProvisions: ["RTA-s45(1)"],
    triggerFacts: ["deposit_interest_waived"],
    requiredFacts: ["deposit_interest_waived"],
    appliesWhen: "A clause addresses whether interest is paid on the deposit.",
    condition: "RTA s. 45(1): the landlord must pay interest on the deposit at the prescribed rate (annually, or at the end of the tenancy if agreed in writing under s. 45(2)).",
    exceptions: ["s. 45(2): written agreement to pay interest at the end of the tenancy, compounded annually."],
    missingFactTreatment: "Only evaluated when a clause addresses deposit interest.",
    tests: ["golden:L02", "unit:DEP-005"],
    evaluate: boolRule("deposit_interest_waived", "The clause says no interest will be paid on the deposit.", "The clause provides for interest on the deposit."),
  },
  {
    id: "DEP-006",
    title: "Security deposit is not non-refundable",
    category: "deposit",
    status: "active",
    authorityIds: ["RTA-s46"],
    primaryAuthorityId: "RTA-s46",
    requiredProvisions: ["RTA-s46(2)", "RTA-s46(5)"],
    triggerFacts: ["deposit_nonrefundable"],
    requiredFacts: ["deposit_nonrefundable"],
    appliesWhen: "A clause describes the security deposit (not a separate fee) as non-refundable or forfeited in full.",
    condition: "RTA s. 46(2), (5): the deposit must be returned, less only permitted deductions, within 10 days.",
    exceptions: ["Separate non-refundable fees are not security deposits and are not assessed by this rule."],
    missingFactTreatment: "Only evaluated when a clause addresses refundability of the deposit.",
    tests: ["golden:L04", "unit:DEP-006"],
    evaluate: boolRule("deposit_nonrefundable", "The clause makes the security deposit (or part of it) non-refundable.", "The clause states the deposit is refundable subject to permitted deductions."),
  },
  {
    id: "ENT-001",
    title: "At least 24 hours' written notice before entry",
    category: "entry",
    status: "active",
    authorityIds: ["RTA-s23"],
    primaryAuthorityId: "RTA-s23",
    requiredProvisions: ["RTA-s23(4)(a)"],
    triggerFacts: ["entry_notice_hours"],
    requiredFacts: ["entry_notice_hours"],
    appliesWhen: "A clause states a notice period for non-emergency landlord entry.",
    condition: "RTA s. 23(4)(a): written notice must be served at least 24 hours before entry made without the tenant's consent.",
    exceptions: ["Entry with the tenant's consent (s. 23(1)) or in an emergency / abandonment (s. 23(2))."],
    missingFactTreatment: "Only evaluated when a notice period is stated.",
    tests: ["golden:L01", "golden:L03", "golden:L06", "unit:ENT-001"],
    evaluate(ctx) {
      const h = num(ctx.trigger);
      if (!Number.isFinite(h)) return { label: "no_clear_match", explanation: "We couldn't read the notice period.", missing: [FACT_LABEL.entry_notice_hours] };
      return h < 24
        ? { label: "potential_conflict", explanation: `The clause allows entry on ${h} hours' notice, less than the 24 hours in s. 23(4)(a).` }
        : { label: "no_issue_found", explanation: `The clause gives ${h} hours' notice before entry.` };
    },
  },
  {
    id: "ENT-002",
    title: "Entry only between 8 a.m. and 8 p.m.",
    category: "entry",
    status: "active",
    authorityIds: ["RTA-s23"],
    primaryAuthorityId: "RTA-s23",
    requiredProvisions: ["RTA-s23(4)(c)"],
    triggerFacts: ["entry_window"],
    requiredFacts: ["entry_window"],
    appliesWhen: "A clause states the hours when noticed entry may happen.",
    condition: "RTA s. 23(4)(c): entry on notice must be between 8 a.m. and 8 p.m.",
    exceptions: ["Entry with consent or in an emergency."],
    missingFactTreatment: "Only evaluated when entry hours are stated.",
    tests: ["golden:L03", "unit:ENT-002"],
    evaluate(ctx) {
      const v = ctx.trigger.value;
      if (v.kind !== "window") return { label: "no_clear_match", explanation: "We couldn't read the entry hours.", missing: [FACT_LABEL.entry_window] };
      const h = (x: number) => `${((x + 11) % 12) + 1} ${x < 12 ? "a.m." : "p.m."}`;
      return v.startHour < 8 || v.endHour > 20
        ? { label: "potential_conflict", explanation: `The clause allows entry from ${h(v.startHour)} to ${h(v.endHour)}, outside 8 a.m.–8 p.m.` }
        : { label: "no_issue_found", explanation: `Entry hours (${h(v.startHour)}–${h(v.endHour)}) are within 8 a.m.–8 p.m.` };
    },
  },
  {
    id: "ENT-003",
    title: "Entry without notice limited to emergencies or abandonment",
    category: "entry",
    status: "active",
    authorityIds: ["RTA-s23"],
    primaryAuthorityId: "RTA-s23",
    requiredProvisions: ["RTA-s23(2)"],
    triggerFacts: ["entry_without_notice_any_reason"],
    requiredFacts: ["entry_without_notice_any_reason"],
    appliesWhen: "A clause allows entry without notice or consent.",
    condition: "RTA s. 23(1)–(2): without consent, entry without notice is allowed only for an emergency or reasonable belief of abandonment.",
    exceptions: ["Tenant consent at the time of entry."],
    missingFactTreatment: "Only evaluated when a clause addresses entry without notice.",
    tests: ["golden:L06", "unit:ENT-003"],
    evaluate: boolRule(
      "entry_without_notice_any_reason",
      "The clause allows the landlord to enter without notice for reasons other than an emergency or abandonment.",
      "The clause limits entry without notice to emergencies (or abandonment).",
    ),
  },
  {
    id: "RNT-001",
    title: "Rent increase notice: at least 3 tenancy months (monthly periodic)",
    category: "rent_increase",
    status: "active",
    authorityIds: ["RTA-s14", "CPLEA-rent"],
    primaryAuthorityId: "RTA-s14",
    requiredProvisions: ["RTA-s14(1)(b)"],
    triggerFacts: ["rent_increase_notice"],
    requiredFacts: ["rent_increase_notice", "tenancy_type", "rent_period"],
    appliesWhen: "Monthly periodic tenancy, and a clause states the notice given before a rent increase.",
    condition: "RTA s. 14(1)(b): a rent increase in a monthly tenancy needs at least 3 tenancy months' written notice.",
    exceptions: ["Weekly tenancies need 12 tenancy weeks; other periodic tenancies 90 days (not assessed here)."],
    missingFactTreatment: "If the tenancy type or rent period is unknown, return No clear match.",
    tests: ["golden:L03", "golden:L07", "unit:RNT-001"],
    evaluate(ctx) {
      const { facts, missing, conflicting } = need(ctx, ["tenancy_type", "rent_period"]);
      const u = unresolved(missing, conflicting);
      if (u) return u;
      const support = [facts.tenancy_type!, facts.rent_period!];
      if (enumv(facts.tenancy_type!) !== "periodic" || enumv(facts.rent_period!) !== "monthly")
        return { label: "no_clear_match", explanation: "This check covers monthly periodic tenancies only; this lease appears to be a different type.", missing: ["a monthly periodic tenancy"], support };
      const v = ctx.trigger.value;
      if (v.kind !== "duration") return { label: "no_clear_match", explanation: "We couldn't read the notice period.", missing: [FACT_LABEL.rent_increase_notice] };
      const months = v.unit === "months" ? v.value : v.unit === "weeks" ? v.value / 4.345 : v.unit === "days" ? v.value / 30.44 : v.value / 730;
      if (v.unit === "days" && v.value >= 85 && v.value < 92)
        return { label: "no_clear_match", explanation: `${v.value} days may or may not equal 3 full tenancy months depending on the calendar, so we can't decide automatically.`, missing: ["notice stated in tenancy months"], support };
      return months < 3
        ? { label: "potential_conflict", explanation: `The clause allows a rent increase on ${v.value} ${v.unit}' notice, less than 3 tenancy months.`, support }
        : { label: "no_issue_found", explanation: `The clause gives ${v.value} ${v.unit}' notice of a rent increase.`, support };
    },
  },
  {
    id: "RNT-002",
    title: "Periodic tenancy: at most one rent increase per 365 days",
    category: "rent_increase",
    status: "active",
    authorityIds: ["REG211-s3", "RTA-s14"],
    primaryAuthorityId: "REG211-s3",
    requiredProvisions: ["REG211-s3(1)"],
    triggerFacts: ["rent_increase_interval_months"],
    requiredFacts: ["rent_increase_interval_months", "tenancy_type"],
    appliesWhen: "Periodic tenancy, and a clause states how often rent may be increased.",
    condition: "Residential Tenancies Ministerial Regulation s. 3(1): no increase until at least 365 days after the start of the tenancy or the last increase.",
    exceptions: [],
    missingFactTreatment: "If the tenancy type is unknown, return No clear match.",
    tests: ["golden:L07", "unit:RNT-002"],
    evaluate(ctx) {
      const { facts, missing, conflicting } = need(ctx, ["tenancy_type"]);
      const u = unresolved(missing, conflicting);
      if (u) return u;
      const support = [facts.tenancy_type!];
      if (enumv(facts.tenancy_type!) !== "periodic")
        return { label: "no_clear_match", explanation: "This check covers periodic tenancies; for fixed terms see the during-term rule.", missing: ["a periodic tenancy"], support };
      const m = num(ctx.trigger);
      return m < 12
        ? { label: "potential_conflict", explanation: `The clause allows rent increases every ${m} months, more often than once per 365 days.`, support }
        : { label: "no_issue_found", explanation: `The clause limits increases to once every ${m} months.`, support };
    },
  },
  {
    id: "RNT-003",
    title: "No rent increase during a fixed term of one year or more",
    category: "rent_increase",
    status: "active",
    authorityIds: ["REG211-s3"],
    primaryAuthorityId: "REG211-s3",
    requiredProvisions: ["REG211-s3(3)"],
    triggerFacts: ["rent_increase_during_fixed_term"],
    requiredFacts: ["rent_increase_during_fixed_term", "tenancy_type", "fixed_term_months"],
    appliesWhen: "Fixed-term tenancy of 12 months or more, and a clause allows increasing rent during the term.",
    condition: "Residential Tenancies Ministerial Regulation s. 3(3): rent can't be increased during a fixed term of one year or more.",
    exceptions: ["Consecutive fixed terms under one year follow the 365-day rule in s. 3(4) (not assessed)."],
    missingFactTreatment: "If the term length is unknown, return No clear match.",
    tests: ["golden:L08", "unit:RNT-003"],
    evaluate(ctx) {
      const allows = bool(ctx.trigger);
      const { facts, missing, conflicting } = need(ctx, ["tenancy_type", "fixed_term_months"]);
      if (allows === false) return { label: "no_issue_found", explanation: "The clause keeps rent fixed for the term.", support: Object.values(facts) as Fact[] };
      const u = unresolved(missing, conflicting);
      if (u) return u;
      const support = [facts.tenancy_type!, facts.fixed_term_months!];
      if (enumv(facts.tenancy_type!) !== "fixed")
        return { label: "no_clear_match", explanation: "This check covers fixed-term tenancies.", missing: ["a fixed-term tenancy"], support };
      const months = num(facts.fixed_term_months!);
      if (months < 12)
        return { label: "no_clear_match", explanation: `The term is ${months} months; increases in fixed terms under one year follow a different rule we don't assess.`, missing: [], support };
      return { label: "potential_conflict", explanation: `The clause allows a rent increase during a ${months}-month fixed term.`, support };
    },
  },
  {
    id: "SUB-001",
    title: "Sublet/assignment consent not refused without reasonable grounds",
    category: "subletting",
    status: "active",
    authorityIds: ["RTA-s22"],
    primaryAuthorityId: "RTA-s22",
    requiredProvisions: ["RTA-s22(2)"],
    triggerFacts: ["sublet_refusal_any_reason"],
    requiredFacts: ["sublet_refusal_any_reason"],
    appliesWhen: "A clause addresses subletting or assignment and the landlord's consent.",
    condition: "RTA s. 22(2): the landlord must not refuse consent to a sublease or assignment unless there are reasonable grounds.",
    exceptions: ["Requiring written consent is allowed (s. 22(1))."],
    missingFactTreatment: "Only evaluated when a clause addresses consent to sublet or assign.",
    tests: ["golden:L06", "golden:L01", "unit:SUB-001"],
    evaluate: boolRule(
      "sublet_refusal_any_reason",
      "The clause lets the landlord refuse a sublet or assignment for any reason, or bans it outright.",
      "The clause requires consent that won't be unreasonably withheld.",
    ),
  },
  {
    id: "SUB-002",
    title: "No fee for sublet/assignment consent",
    category: "subletting",
    status: "active",
    authorityIds: ["RTA-s22"],
    primaryAuthorityId: "RTA-s22",
    requiredProvisions: ["RTA-s22(6)"],
    triggerFacts: ["sublet_consent_fee"],
    requiredFacts: ["sublet_consent_fee"],
    appliesWhen: "A clause charges for the landlord's consent to sublet or assign.",
    condition: "RTA s. 22(6): a landlord must not charge a fee or other consideration for giving consent.",
    exceptions: [],
    missingFactTreatment: "Only evaluated when a consent fee is stated.",
    tests: ["golden:L06", "unit:SUB-002"],
    evaluate(ctx) {
      const fee = money(ctx.trigger);
      return fee > 0
        ? { label: "potential_conflict", explanation: `The clause charges ${fmt$(fee)} for consent to sublet or assign.` }
        : { label: "no_issue_found", explanation: "The clause does not charge for consent." };
    },
  },
  {
    id: "END-001",
    title: "Fixed term ends without the tenant giving notice",
    category: "ending_tenancy",
    status: "active",
    authorityIds: ["RTA-s15"],
    primaryAuthorityId: "RTA-s15",
    requiredProvisions: ["RTA-s15"],
    triggerFacts: ["fixed_term_end_notice_required"],
    requiredFacts: ["fixed_term_end_notice_required"],
    appliesWhen: "Fixed-term tenancy, and a clause requires notice to end it on its end date.",
    condition: "RTA s. 15: notice to terminate is not required to end a fixed term tenancy, despite any agreement to the contrary.",
    exceptions: ["Parties may separately agree to a new tenancy; an implied periodic tenancy may arise if the tenant stays (s. 13)."],
    missingFactTreatment: "Only evaluated when a clause addresses ending the fixed term.",
    tests: ["golden:L08", "unit:END-001"],
    evaluate: boolRule(
      "fixed_term_end_notice_required",
      "The clause requires the tenant to give notice to end the fixed term (or be renewed/charged).",
      "The clause states the fixed term ends on its end date without notice.",
    ),
  },
  {
    id: "END-002",
    title: "Monthly periodic: tenant notice of one tenancy month",
    category: "ending_tenancy",
    status: "active",
    authorityIds: ["RTA-s8", "RTA-s3"],
    primaryAuthorityId: "RTA-s8",
    requiredProvisions: ["RTA-s8(1)(a)"],
    triggerFacts: ["periodic_tenant_notice"],
    requiredFacts: ["periodic_tenant_notice", "tenancy_type", "rent_period"],
    appliesWhen: "Monthly periodic tenancy, and a clause states how much notice the tenant must give to move out.",
    condition: "RTA s. 8(1)(a) with s. 3(1): a tenant may end a monthly periodic tenancy with one full tenancy month's notice; a longer requirement would waive this right.",
    exceptions: [],
    missingFactTreatment: "If the tenancy type or rent period is unknown, return No clear match.",
    tests: ["golden:L07", "golden:L03", "unit:END-002"],
    evaluate(ctx) {
      const { facts, missing, conflicting } = need(ctx, ["tenancy_type", "rent_period"]);
      const u = unresolved(missing, conflicting);
      if (u) return u;
      const support = [facts.tenancy_type!, facts.rent_period!];
      if (enumv(facts.tenancy_type!) !== "periodic" || enumv(facts.rent_period!) !== "monthly")
        return { label: "no_clear_match", explanation: "This check covers monthly periodic tenancies only.", missing: ["a monthly periodic tenancy"], support };
      const v = ctx.trigger.value;
      if (v.kind !== "duration") return { label: "no_clear_match", explanation: "We couldn't read the notice period.", missing: [FACT_LABEL.periodic_tenant_notice] };
      const months = v.unit === "months" ? v.value : v.unit === "days" ? v.value / 30.44 : v.unit === "weeks" ? v.value / 4.345 : 0;
      if (v.unit === "days" && v.value > 28 && v.value <= 31)
        return { label: "no_clear_match", explanation: `${v.value} days may differ from one full tenancy month depending on the calendar.`, missing: ["notice stated in tenancy months"], support };
      return months > 1.05
        ? { label: "potential_conflict", explanation: `The clause requires ${v.value} ${v.unit}' notice from the tenant, more than one tenancy month.`, support }
        : { label: "no_issue_found", explanation: `The clause requires ${v.value} ${v.unit}' notice from the tenant.`, support };
    },
  },
  {
    id: "GEN-001",
    title: "No waiver of rights under the Act",
    category: "general",
    status: "active",
    authorityIds: ["RTA-s3"],
    primaryAuthorityId: "RTA-s3",
    requiredProvisions: ["RTA-s3(1)"],
    triggerFacts: ["rta_waiver"],
    requiredFacts: ["rta_waiver"],
    appliesWhen: "A clause says the tenant waives or gives up rights or protections under the Residential Tenancies Act.",
    condition: "RTA s. 3(1): any waiver or release by a tenant of the rights, benefits or protections under the Act is void.",
    exceptions: [],
    missingFactTreatment: "Only evaluated when a clause addresses waiver.",
    tests: ["golden:L04", "unit:GEN-001"],
    evaluate: boolRule("rta_waiver", "The clause has the tenant waive rights or protections under the Act.", "The clause confirms the Act prevails over the agreement."),
  },
  // ---- Research leads: no automated conclusions ----
  {
    id: "LEAD-LATE-FEE",
    title: "Late-payment fees",
    category: "fees",
    status: "research_lead",
    authorityIds: ["REG55-s2", "CPLEA-fees"],
    primaryAuthorityId: "CPLEA-fees",
    triggerFacts: ["late_fee"],
    requiredFacts: [],
    appliesWhen: "A clause charges a fee for paying rent late.",
    condition: "No current Alberta statute or regulation setting a general limit on late fees was verified (the 2020 regulation was temporary).",
    exceptions: [],
    missingFactTreatment: "Always No clear match, with links to guidance.",
    tests: ["golden:L02", "golden:L05"],
  },
  {
    id: "LEAD-BREAK-FEE",
    title: "Lease-break fees and liquidated damages",
    category: "fees",
    status: "research_lead",
    authorityIds: ["RTA-s27", "CPLEA-fees"],
    primaryAuthorityId: "RTA-s27",
    triggerFacts: ["lease_break_fee"],
    requiredFacts: [],
    appliesWhen: "A clause charges a fixed amount if the tenant ends a fixed term early.",
    condition: "The Act sets no fixed lease-break fee; the landlord's claim depends on actual losses and mitigation (s. 27), which this tool can't assess.",
    exceptions: ["Domestic-violence early termination has its own protections (s. 47.3)."],
    missingFactTreatment: "Always No clear match.",
    tests: ["golden:L05"],
  },
  {
    id: "LEAD-INCENTIVE",
    title: "Move-in incentive repayment (clawback)",
    category: "fees",
    status: "research_lead",
    authorityIds: ["CPLEA-fees"],
    primaryAuthorityId: "CPLEA-fees",
    triggerFacts: ["incentive_clawback"],
    requiredFacts: [],
    appliesWhen: "A clause requires repaying a rent discount or move-in incentive if the lease ends early.",
    condition: "We found no specific primary authority on incentive clawbacks; outcomes depend on contract law and facts.",
    exceptions: [],
    missingFactTreatment: "Always No clear match.",
    tests: ["golden:L08"],
  },
  {
    id: "LEAD-REPAIRS",
    title: "Repair responsibilities",
    category: "repairs",
    status: "research_lead",
    authorityIds: ["RTA-s16"],
    primaryAuthorityId: "RTA-s16",
    triggerFacts: ["repairs_disclaimed"],
    requiredFacts: [],
    appliesWhen: "A clause shifts repair responsibility to the tenant or disclaims landlord repairs.",
    condition: "s. 16(c) requires premises to meet minimum public-health housing standards; whether a repair clause conflicts depends on the standards and facts, which this tool doesn't verify.",
    exceptions: [],
    missingFactTreatment: "Always No clear match.",
    tests: ["golden:L04"],
  },
  {
    id: "LEAD-PETS",
    title: "Pet terms",
    category: "pets",
    status: "research_lead",
    authorityIds: [],
    primaryAuthorityId: "",
    triggerFacts: ["pets_term"],
    requiredFacts: [],
    appliesWhen: "A clause restricts pets or charges pet fees or deposits.",
    condition: "The Act has no pet-specific provision we verified; condo bylaws and other laws may apply.",
    exceptions: [],
    missingFactTreatment: "Always No clear match.",
    tests: ["golden:L01"],
  },
  {
    id: "LEAD-UTILITIES",
    title: "Utilities",
    category: "utilities",
    status: "research_lead",
    authorityIds: [],
    primaryAuthorityId: "",
    triggerFacts: ["utilities_term"],
    requiredFacts: [],
    appliesWhen: "A clause allocates utilities between landlord and tenant.",
    condition: "The Act has no utilities-allocation rule we verified; utility terms are generally contractual.",
    exceptions: [],
    missingFactTreatment: "Always No clear match.",
    tests: ["golden:L01"],
  },
];

export const RULE_BY_ID: Record<string, Rule> = Object.fromEntries(RULES.map((r) => [r.id, r]));
export const ACTIVE_RULES = RULES.filter((r) => r.status === "active");
