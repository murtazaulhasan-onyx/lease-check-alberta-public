import "server-only";
/**
 * Cost estimate from the actual request-building path (prepareReview): the selected transcript,
 * system instructions, output schema, retrieved law and rule catalog — exactly what a paid review
 * would send. No provider call is made: the input size is a local, conservative upper bound
 * (estimateInputTokens, calibrated so it exceeds every measured prompt). Nothing leaves the server.
 *
 * Two numbers:
 *  - expected: a typical cost (input calibrated to measured runs; output from clause count)
 *  - maxBudget: the most the call can cost (input upper bound + the full output allowance) times
 *    allowed attempts. This is what is compared with the per-review ceiling to permit a call.
 */
import { approvalDigest, type ApprovalConfig, type ApprovalSelection } from "./approval";
import { prepareReview } from "./pipeline";
import { estimateInputTokens } from "./providers/anthropic";
import { PRICE_PER_MTOK, PRICING_CHECKED } from "./providers/pricing";
import type { LeasePage, RetrievalMode } from "./types";

/** Measured input was 0.85-0.86x the upper-bound estimate (L02: 15,510 vs 18,218 and 16,255 vs 19,000). */
const EXPECTED_INPUT_RATIO = 0.86;
/** Measured output was about 150-360 tokens per clause on the synthetic leases. */
const EXPECTED_OUTPUT_PER_CLAUSE = 250;
const EXPECTED_OUTPUT_BASE = 300;

export interface CostSettings {
  fixture: boolean;
  provider: string;
  model: string;
  mode: RetrievalMode;
  maxOutputTokens: number;
  maxInputTokens: number;
  attempts: number;
  /** Per-review ceiling in USD; a call is permitted only when maxBudget <= cap. */
  capUsd: number;
}

export interface Estimate {
  provider: string;
  model: string;
  fixture: boolean;
  sendsToAnthropic: boolean;
  pricingVersion: string;
  pages: number[];
  totalPages: number;
  clauses: number;
  stopsBeforeAi: boolean;
  scopeStatus: string;
  inputTokensUpper: number;
  expected: { inputTokens: number; outputTokens: number; usd: number };
  maxBudgetUsd: number;
  capUsd: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  attempts: number;
  fits: boolean;
  reason?: string;
  approval: { digest: string; config: ApprovalConfig };
}

const round = (x: number) => Math.round(x * 10000) / 10000;

export function approvalConfig(s: CostSettings): ApprovalConfig {
  return { provider: s.provider, model: s.model, pricingVersion: PRICING_CHECKED, mode: s.mode, maxOutputTokens: s.maxOutputTokens, maxInputTokens: s.maxInputTokens, attempts: s.attempts, capUsd: s.capUsd };
}

export async function estimateReview(pages: LeasePage[], totalPages: number, sel: ApprovalSelection, s: CostSettings): Promise<Estimate> {
  const prep = prepareReview(pages, s.mode);
  const price = PRICE_PER_MTOK[s.model] ?? { input: 0, output: 0 };
  const stops = !prep.req;
  const upper = !stops && !s.fixture ? estimateInputTokens(prep.req!) : 0;
  const expOut = stops || s.fixture ? 0 : Math.min(s.maxOutputTokens, EXPECTED_OUTPUT_BASE + EXPECTED_OUTPUT_PER_CLAUSE * prep.clauses.length);
  const expIn = Math.round(upper * EXPECTED_INPUT_RATIO);
  const expectedUsd = (expIn * price.input + expOut * price.output) / 1e6;
  const maxBudget = stops || s.fixture ? 0 : ((upper * price.input + s.maxOutputTokens * price.output) / 1e6) * s.attempts;
  let reason: string | undefined;
  if (!s.fixture && !stops) {
    if (!PRICE_PER_MTOK[s.model]) reason = `No verified price for ${s.model}.`;
    else if (upper > s.maxInputTokens) reason = `The selected pages need about ${upper.toLocaleString()} input tokens (upper bound); the limit per review is ${s.maxInputTokens.toLocaleString()}.`;
    else if (maxBudget > s.capUsd + 1e-9) reason = `The maximum cost (US$${maxBudget.toFixed(3)}) is above the per-review limit (US$${s.capUsd.toFixed(3)}).`;
  }
  const cfg = approvalConfig(s);
  return {
    provider: s.provider,
    model: s.model,
    fixture: s.fixture,
    sendsToAnthropic: !s.fixture && !stops,
    pricingVersion: PRICING_CHECKED,
    pages: pages.map((p) => p.number),
    totalPages,
    clauses: prep.clauses.length,
    stopsBeforeAi: stops,
    scopeStatus: prep.scope.status,
    inputTokensUpper: upper,
    expected: { inputTokens: expIn, outputTokens: expOut, usd: round(expectedUsd) },
    maxBudgetUsd: round(maxBudget),
    capUsd: round(s.capUsd),
    maxInputTokens: s.maxInputTokens,
    maxOutputTokens: s.maxOutputTokens,
    attempts: s.attempts,
    fits: !reason,
    reason,
    approval: { digest: await approvalDigest(sel, cfg), config: cfg },
  };
}

/**
 * When a selection doesn't fit: the first 10 pages (if that fits) and the largest prefix of the
 * selection that fits. Binary search over prefixes keeps this to a handful of request builds.
 */
export async function suggestFittingSelections(
  pages: LeasePage[],
  totalPages: number,
  makeSel: (subset: LeasePage[]) => ApprovalSelection,
  s: CostSettings,
): Promise<{ label: string; pageNumbers: number[]; maxBudgetUsd: number }[]> {
  const fits = async (n: number) => (await estimateReview(pages.slice(0, n), totalPages, makeSel(pages.slice(0, n)), s)).fits;
  const out: { label: string; pageNumbers: number[]; maxBudgetUsd: number }[] = [];
  let lo = 0;
  let hi = pages.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (await fits(mid)) lo = mid;
    else hi = mid - 1;
  }
  const push = async (label: string, subset: LeasePage[]) => {
    const e = await estimateReview(subset, totalPages, makeSel(subset), s);
    if (e.fits && subset.length) out.push({ label, pageNumbers: subset.map((p) => p.number), maxBudgetUsd: e.maxBudgetUsd });
  };
  if (pages.length > 10 && lo >= 10) await push("First 10 pages", pages.slice(0, 10));
  if (lo > 0 && lo !== 10) await push(lo === 1 ? `Page ${pages[0].number} only (largest that fits)` : `First ${lo} pages (largest that fits)`, pages.slice(0, lo));
  return out;
}
