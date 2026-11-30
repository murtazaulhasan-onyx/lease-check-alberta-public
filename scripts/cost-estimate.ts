/**
 * Prints the estimated and worst-case cost of AI reviews for the built-in samples, using the same
 * request builder as the app. No network calls.
 *   npx tsx scripts/cost-estimate.ts [--model claude-sonnet-5-5] [--max-tokens 6000] [--attempts 1]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEASES } from "../src/fixtures/leases";
import { runReview } from "../src/lib/pipeline";
import { estimateInputTokens } from "../src/lib/providers/anthropic";
import { PRICE_PER_MTOK } from "../src/lib/providers/pricing";
import { ProviderError, type ReviewProvider } from "../src/lib/providers/types";

const args = process.argv.slice(2);
const arg = (k: string, d: string) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const model = arg("model", "claude-sonnet-5-5");
const maxTokens = Number(arg("max-tokens", "5600"));
const attempts = Number(arg("attempts", "1"));
const price = PRICE_PER_MTOK[model];

// Measured usage from the committed model run (input incl. cache writes; output), if present.
const measured: Record<string, { input: number; output: number }> = {};
try {
  const j = JSON.parse(readFileSync(join(__dirname, "..", "eval", "results", `latest-anthropic-${model}-structured.json`), "utf8"));
  for (const s of j.runs[0].scores)
    measured[s.lease] = { input: (s.usage.inputTokens ?? 0) + (s.usage.cacheWriteTokens ?? 0) + (s.usage.cacheReadTokens ?? 0), output: s.usage.outputTokens ?? 0 };
} catch {
  // no measured run available
}

async function main() {
  const rows: string[] = [];
  let maxEst = 0;
  for (const l of LEASES) {
    let est = 0;
    const probe: ReviewProvider = {
      id: "anthropic",
      model,
      fixture: false,
      analyze: async (req) => {
        est = estimateInputTokens(req);
        throw new ProviderError("provider_error", "probe");
      },
    };
    await runReview(l.pages.map((text, i) => ({ number: i + 1, text })), { provider: probe, maxAttempts: 1 });
    maxEst = Math.max(maxEst, est);
    const m = measured[l.id];
    const expected = m && m.input ? (m.input * price.input + m.output * price.output) / 1e6 : null;
    const worst = ((est * price.input + maxTokens * price.output) / 1e6) * attempts;
    rows.push(`| ${l.id} | ${est || "— (stops before AI)"} | ${m?.input || "—"} | ${m?.output || "—"} | ${expected == null ? "—" : `$${expected.toFixed(4)}`} | ${est ? `$${worst.toFixed(4)}` : "$0"} |`);
  }
  console.log(`Model ${model} ($${price.input}/$${price.output} per MTok) · max_tokens ${maxTokens} · attempts ${attempts} · no prompt caching in bm25 mode\n`);
  console.log("| Sample | Est. input tokens (conservative) | Measured input | Measured output | Measured cost, no caching | Worst case |");
  console.log("|---|---|---|---|---|---|");
  console.log(rows.join("\n"));
  console.log(`\nLargest estimated prompt: ${maxEst} tokens. Worst case per review at that prompt: $${(((maxEst * price.input + maxTokens * price.output) / 1e6) * attempts).toFixed(4)}`);
}
main();
