/**
 * Core domain types for Lease Check for Alberta Renters.
 * Everything here is plain data so it can cross the browser / Worker / Node (eval) boundary.
 */

/**
 * potential_conflict / no_issue_found: decided only by deterministic rules over validated facts.
 * research_lead: supported by retrieved current law but needs interpretation or more facts
 *   (never a validated conclusion; includes AI-suggested concerns the rules can't confirm).
 * no_clear_match: inconclusive (missing authority, disagreement, conflicting terms, missing facts).
 */
export type Label = "potential_conflict" | "no_issue_found" | "research_lead" | "no_clear_match";

export const LABEL_TEXT: Record<Label, string> = {
  potential_conflict: "Potential conflict",
  no_issue_found: "No issue found in this check",
  research_lead: "Worth researching",
  no_clear_match: "No clear match",
};

export type Category =
  | "rent"
  | "rent_increase"
  | "deposit"
  | "fees"
  | "entry"
  | "repairs"
  | "utilities"
  | "pets"
  | "subletting"
  | "ending_tenancy"
  | "general";

export const CATEGORY_TEXT: Record<Category, string> = {
  rent: "Rent",
  rent_increase: "Rent increases",
  deposit: "Security deposit",
  fees: "Fees",
  entry: "Landlord entry",
  repairs: "Repairs & maintenance",
  utilities: "Utilities",
  pets: "Pets",
  subletting: "Subletting & assignment",
  ending_tenancy: "Ending the tenancy",
  general: "General terms",
};

export type InputSource = "sample" | "paste" | "pdf" | "photo";

export interface LeasePage {
  /** 1-based page number in the order the user confirmed. */
  number: number;
  text: string;
}

export interface Clause {
  id: string; // stable within one review, e.g. "c7"
  /** Human reference as printed in the lease, e.g. "4", "12.2", "Schedule A", "¶3". */
  ref: string;
  page: number;
  heading?: string;
  text: string;
  /** Character offsets into the page text. */
  start: number;
  end: number;
}

export type Unit = "hours" | "days" | "weeks" | "months";

export type FactValue =
  | { kind: "money"; amount: number }
  | { kind: "number"; value: number }
  | { kind: "duration"; value: number; unit: Unit }
  | { kind: "bool"; value: boolean }
  | { kind: "enum"; value: string }
  | { kind: "window"; startHour: number; endHour: number };

export interface Fact {
  name: FactName;
  value: FactValue;
  clauseId: string;
  /** Exact text copied from the clause that supports the value. */
  quote: string;
}

export type FactName =
  | "monthly_rent"
  | "rent_period"
  | "tenancy_type"
  | "fixed_term_months"
  | "security_deposit"
  | "deposit_increase_required"
  | "deposit_return_days"
  | "deposit_wear_and_tear_deduction"
  | "deposit_interest_waived"
  | "deposit_nonrefundable"
  | "entry_notice_hours"
  | "entry_window"
  | "entry_without_notice_any_reason"
  | "rent_increase_notice"
  | "rent_increase_interval_months"
  | "rent_increase_during_fixed_term"
  | "sublet_refusal_any_reason"
  | "sublet_consent_fee"
  | "fixed_term_end_notice_required"
  | "periodic_tenant_notice"
  | "rta_waiver"
  | "late_fee"
  | "lease_break_fee"
  | "incentive_clawback"
  | "repairs_disclaimed"
  | "pets_term"
  | "utilities_term"
  | "cross_reference";

export interface ClauseAnalysis {
  clauseId: string;
  categories: Category[];
  instructionLikeText: boolean;
}

export interface CandidateFinding {
  clauseId: string;
  ruleId: string;
  /** Models may only propose these; research_lead is assigned by the pipeline. */
  label: Exclude<Label, "research_lead">;
  authorityIds: string[];
  quote: string;
  rationale: string;
}

/** What a provider (model or fixture) returns, after schema validation. */
export interface ProviderOutput {
  clauses: ClauseAnalysis[];
  facts: Fact[];
  candidates: CandidateFinding[];
}

export interface Usage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export type RetrievalMode = "bm25" | "curated_all" | "full_corpus";

export type ScopeStatus = "in_scope" | "uncertain" | "out_of_scope";

export interface ScopeAssessment {
  status: ScopeStatus;
  reasons: string[];
}

export interface Finding {
  id: string;
  clauseId: string;
  clauseRef: string;
  page: number;
  ruleId: string;
  ruleTitle: string;
  category: Category;
  label: Label;
  /** The exact rule and condition assessed, in plain words. */
  conditionAssessed: string;
  /** Why this label: for conflicts the grounded reason; for no-clear-match, what's missing. */
  explanation: string;
  missing: string[];
  /** Verified quote spans from the confirmed lease text. */
  evidence: { clauseId: string; quote: string }[];
  /** Authority IDs, all resolved against the verified corpus. */
  authorityIds: string[];
  /** Notes from validation (downgrades, rejections) for transparency. */
  validationNotes: string[];
  /** Who produced the result: a deterministic rule, or an AI suggestion the rules could not confirm. */
  origin: "rule" | "model_suggestion" | "coverage";
  /** For model suggestions: the model's stated reason (shown as unverified). */
  modelRationale?: string;
}

export type CoverageState = "completed" | "research" | "inconclusive" | "not_addressed" | "not_automated";

export interface CoverageItem {
  ruleId: string;
  title: string;
  category: Category;
  state: CoverageState;
  findingIds: string[];
}

export type ReviewStatus = "complete" | "out_of_scope" | "failed";

export type FailureCode =
  | "provider_unavailable"
  | "input_too_large"
  | "quota_exhausted"
  | "jurisdiction_unsupported"
  | "approval_required"
  | "approval_stale"
  | "duplicate_request"
  | "over_limit"
  | "demo_not_configured"
  | "provider_timeout"
  | "provider_error"
  | "malformed_output"
  | "validation_failed"
  | "input_rejected"
  | "confirmation_required"
  | "public_mode_restricted"
  | "access_required"
  | "consent_required"
  | "rate_limited";

export interface ValidationIssue {
  kind:
    | "schema"
    | "unknown_clause"
    | "fabricated_quote"
    | "bad_fact_value"
    | "unknown_rule"
    | "inactive_rule"
    | "authority_not_supplied"
    | "unknown_authority"
    | "contradictory"
    | "unsupported_conclusion";
  detail: string;
}

export interface ReviewMeta {
  provider: string;
  model: string;
  fixtureMode: boolean;
  promptVersion: string;
  rulesetVersion: string;
  corpusVersion: string;
  retrievalMode: RetrievalMode;
  retrievalVersion: string;
  elapsedMs: number;
  usage: Usage;
  /** Estimated USD from list prices (null for fixture runs or unknown models). */
  estimatedCostUsd: number | null;
  attempts: number;
  /** "configured": the server's provider. "fixture_backup": the user chose the offline fixture. */
  providerChoice?: "configured" | "fixture_backup";
  /** Jurisdiction whose law was applied (Alberta only in this release). */
  jurisdiction?: "AB";
  /** Original page numbers reviewed, and the document's page count (partial-review disclosure). */
  pages?: { reviewed: number[]; total: number };
}

export interface ReviewResult {
  status: ReviewStatus;
  failure?: { code: FailureCode; message: string };
  scope: ScopeAssessment;
  clauses: Clause[];
  clauseAnalyses: ClauseAnalysis[];
  findings: Finding[];
  coverage: CoverageItem[];
  notices: string[];
  validationIssues: ValidationIssue[];
  /** Per clause: the verified sources supplied to the analysis (omitted in full-corpus mode). */
  retrieved: Record<string, { id: string; citation: string; via: "ranked" | "section_context" | "cross_reference" | "definition" }[]>;
  meta: ReviewMeta;
}
