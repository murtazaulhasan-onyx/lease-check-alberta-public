import { serverConfig, serverProvider } from "@/lib/server/config";
import { handleEstimate } from "@/lib/server/handleReview";

export const dynamic = "force-dynamic";

/**
 * Cost estimate for a selection: builds the exact provider request on this server and returns the
 * expected cost and the maximum budget. No model call, no quota, no storage, no logging.
 */
export async function POST(request: Request) {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > 256 * 1024) return Response.json({ error: { code: "input_rejected", message: "The request is too large." } }, { status: 413 });
  if (!(request.headers.get("content-type") ?? "").includes("application/json"))
    return Response.json({ error: { code: "input_rejected", message: "Expected JSON." } }, { status: 415 });
  const cfg = serverConfig();
  const clientKey = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const { status, body } = await handleEstimate(await request.text(), { clientKey, accessToken: request.headers.get("cf-access-jwt-assertion") }, cfg, serverProvider(cfg));
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
