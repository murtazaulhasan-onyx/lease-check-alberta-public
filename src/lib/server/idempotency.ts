import "server-only";
/**
 * One paid analysis per approval. The client sends a fresh idempotency key with each approval; the
 * first request that claims it may proceed, and any repeat (double click, network retry) is refused
 * before quota or the model is touched. Locally: process memory. Hosted: the same D1 database as the
 * shared quota, with an atomic insert, so the guarantee holds across Worker instances.
 */
import type { QuotaDb } from "./quota";

export interface IdempotencyStore {
  /** True if this key was unused and is now claimed. */
  claim(key: string): Promise<boolean>;
}

const seen = new Map<string, number>();
const TTL_MS = 24 * 3600_000;

export const memoryIdempotency: IdempotencyStore = {
  async claim(key) {
    const now = Date.now();
    if (seen.size > 10_000) for (const [k, t] of seen) if (now - t > TTL_MS) seen.delete(k);
    if (seen.has(key)) return false;
    seen.set(key, now);
    return true;
  },
};

export function resetMemoryIdempotency() {
  seen.clear();
}

export function d1Idempotency(db: QuotaDb): IdempotencyStore {
  return {
    async claim(key) {
      await db.prepare("CREATE TABLE IF NOT EXISTS review_requests (k TEXT PRIMARY KEY, at INTEGER NOT NULL)").bind().run();
      const row = await db.prepare("INSERT INTO review_requests (k, at) VALUES (?1, ?2) ON CONFLICT(k) DO NOTHING RETURNING k").bind(key, Date.now()).first();
      return !!row;
    },
  };
}
