/**
 * Anthropic first-party API list prices (USD per million tokens), used only to ESTIMATE per-review
 * cost in run details and evaluation reports. Source: Anthropic model/pricing documentation via the
 * claude-api reference, cached 2026-11-03, checked 2026-11-20. Re-check before quoting costs; the
 * invoice is authoritative.
 */
export const PRICING_CHECKED = "2026-11-20";

export const PRICE_PER_MTOK: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-sonnet-5": { input: 2, output: 10 },
};

/** Candidate models for the extraction step, compared on the synthetic benchmark. */
export const CANDIDATE_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"] as const;

/** Cache reads bill at 0.1x and cache writes (5-minute TTL) at 1.25x the input price. */
export function estimateCostUsd(model: string, usage: { inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheWriteTokens?: number }): number | null {
  const p = PRICE_PER_MTOK[model];
  if (!p || (usage.inputTokens == null && usage.outputTokens == null)) return null;
  const input = (usage.inputTokens ?? 0) * p.input + (usage.cacheReadTokens ?? 0) * p.input * 0.1 + (usage.cacheWriteTokens ?? 0) * p.input * 1.25;
  return (input + (usage.outputTokens ?? 0) * p.output) / 1e6;
}

/** Rough pre-run estimate: ~4 characters per token, plus an output allowance per review. */
export function preRunEstimateUsd(model: string, inputChars: number, reviews: number, outputTokensPerReview = 6000): number | null {
  const p = PRICE_PER_MTOK[model];
  if (!p) return null;
  return ((inputChars / 4) * p.input + reviews * outputTokensPerReview * p.output) / 1e6;
}
