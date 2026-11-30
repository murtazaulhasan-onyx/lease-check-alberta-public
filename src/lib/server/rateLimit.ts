import "server-only";

/**
 * Best-effort, in-memory limiter (per server instance / Worker isolate). It bounds accidental
 * loops and casual abuse; it is not a distributed quota. For a public deployment with a paid
 * model, add a Cloudflare rate-limiting rule as well (documented in DEPLOYMENT.md).
 */
const hits = new Map<string, number[]>();
let day = new Date().toISOString().slice(0, 10);
let dayCount = 0;

export function checkRate(key: string, perMin: number, dailyCap: number, now = Date.now()): { ok: true } | { ok: false; reason: string } {
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    dayCount = 0;
  }
  if (dayCount >= dailyCap) return { ok: false, reason: "The daily review limit for this server has been reached." };
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= perMin) return { ok: false, reason: "Too many reviews in the last minute. Please wait and try again." };
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  dayCount++;
  return { ok: true };
}

export function resetRateLimiter() {
  hits.clear();
  dayCount = 0;
}
