import { handleEstimate, type RequestContext } from "../../src/lib/server/handleReview";
import type { ServerConfig } from "../../src/lib/server/config";
import type { ReviewProvider } from "../../src/lib/providers/types";

export const newKey = () => crypto.randomUUID().replace(/-/g, "");

/** Get an estimate through the real endpoint and attach its approval, as the UI does. */
export async function approved(body: Record<string, unknown>, cfg: ServerConfig, provider: ReviewProvider, ctx: Partial<RequestContext> = {}, key = newKey()): Promise<string> {
  const r = await handleEstimate(JSON.stringify(body), { clientKey: "estimate", ...ctx }, cfg, provider);
  if (r.status !== 200) throw new Error(`estimate failed: ${r.status} ${JSON.stringify(r.body)}`);
  const e = (r.body as { estimate: { approval: { digest: string }; maxBudgetUsd: number } }).estimate;
  return JSON.stringify({ ...body, approval: { digest: e.approval.digest, maxBudgetUsd: e.maxBudgetUsd, idempotencyKey: key } });
}
