import { serverConfig, serverProvider } from "@/lib/server/config";
import { handleReview } from "@/lib/server/handleReview";
import { d1Idempotency } from "@/lib/server/idempotency";
import { quotaDb, reserveReview } from "@/lib/server/quota";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > 256 * 1024) return Response.json({ error: { code: "input_rejected", message: "The request is too large." } }, { status: 413 });
  if (!(request.headers.get("content-type") ?? "").includes("application/json"))
    return Response.json({ error: { code: "input_rejected", message: "Expected JSON." } }, { status: 415 });

  const cfg = serverConfig();
  const clientKey = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const body = await request.text();
  const db = cfg.globalQuota ? await quotaDb() : null;
  const { status, body: out } = await handleReview(
    body,
    {
      clientKey,
      accessToken: request.headers.get("cf-access-jwt-assertion"),
      reserveQuota: db && cfg.globalQuota ? () => reserveReview(db, cfg.globalQuota!) : undefined,
      idempotency: db ? d1Idempotency(db) : undefined,
    },
    cfg,
    serverProvider(cfg),
  );
  return Response.json(out, { status, headers: { "Cache-Control": "no-store" } });
}
