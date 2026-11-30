import "server-only";
/**
 * Paid-review quota shared by every Worker instance, stored in Cloudflare D1.
 *
 * D1 writes go to a single primary database, so a conditional increment is atomic across
 * instances (unlike the per-isolate rate limiter). Two counters: a total for the whole demo and
 * one per UTC day. Each reservation increments both, conservatively: if the daily cap is hit after
 * the total was incremented, the total keeps that count (fewer reviews, never more).
 */

/** The subset of the D1 API used here (keeps the module testable without Cloudflare). */
export interface QuotaDb {
  prepare(sql: string): { bind(...values: unknown[]): { first<T = Record<string, unknown>>(): Promise<T | null>; run(): Promise<unknown> } };
}

const CREATE = "CREATE TABLE IF NOT EXISTS review_quota (k TEXT PRIMARY KEY, n INTEGER NOT NULL)";
// Insert at 1, or increment only while below the cap. RETURNING yields no row when the cap is reached.
const INCREMENT = "INSERT INTO review_quota (k, n) VALUES (?1, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1 WHERE n < ?2 RETURNING n";

export async function reserveReview(db: QuotaDb, caps: { total: number; daily: number }, now = new Date()): Promise<{ ok: true; total: number; today: number } | { ok: false; reason: string }> {
  await db.prepare(CREATE).bind().run();
  const total = await db.prepare(INCREMENT).bind("total", caps.total).first<{ n: number }>();
  if (!total) return { ok: false, reason: "The review allowance for this demo has been used up." };
  const day = await db.prepare(INCREMENT).bind(`day:${now.toISOString().slice(0, 10)}`, caps.daily).first<{ n: number }>();
  if (!day) return { ok: false, reason: "Today's review allowance for this demo has been used up. Please try again tomorrow." };
  return { ok: true, total: total.n, today: day.n };
}

export async function quotaUsage(db: QuotaDb): Promise<Record<string, number>> {
  await db.prepare(CREATE).bind().run();
  const rows = (await db.prepare("SELECT json_group_object(k, n) AS o FROM review_quota").bind().first<{ o: string }>())?.o;
  return rows ? JSON.parse(rows) : {};
}

/** The D1 binding for the shared quota and idempotency, when running on Workers with one configured. */
export async function quotaDb(): Promise<QuotaDb | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    return (env.QUOTA_DB as QuotaDb | undefined) ?? null;
  } catch {
    return null; // `next start` on Node: no Cloudflare bindings
  }
}
