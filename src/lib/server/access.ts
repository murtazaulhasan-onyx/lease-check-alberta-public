import "server-only";
/**
 * Cloudflare Access token verification for the pilot.
 *
 * Cloudflare Access puts a signed JWT in the `Cf-Access-Jwt-Assertion` header of every request it
 * admits. The app verifies that token itself (RS256 signature against the team's published keys,
 * issuer, audience, expiry, optional email allowlist). Edge protection alone is not trusted: a
 * request that reaches the Worker another way (e.g. the workers.dev hostname) has no valid token
 * and is refused.
 */
import type { PilotConfig } from "./config";

export type AccessResult = { ok: true; email: string } | { ok: false; reason: string };

interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}
type Fetcher = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

let cache: { team: string; at: number; keys: Jwk[] } | null = null;
const KEY_TTL_MS = 10 * 60_000;

const b64urlToBytes = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const b64urlJson = (s: string) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function keysFor(team: string, fetcher: Fetcher, now: number): Promise<Jwk[]> {
  if (cache && cache.team === team && now - cache.at < KEY_TTL_MS) return cache.keys;
  const res = await fetcher(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("certs unavailable");
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = (body.keys ?? []).filter((k) => k.kty === "RSA" && k.kid && k.n && k.e);
  cache = { team, at: now, keys };
  return keys;
}

export function resetAccessKeyCache() {
  cache = null;
}

export async function verifyAccessToken(token: string | null | undefined, pilot: PilotConfig, opts: { fetcher?: Fetcher; now?: number } = {}): Promise<AccessResult> {
  if (!token) return { ok: false, reason: "missing" };
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return { ok: false, reason: "malformed" };
  let header: { alg?: string; kid?: string };
  let claims: { iss?: string; aud?: string | string[]; exp?: number; nbf?: number; email?: string };
  try {
    header = b64urlJson(parts[0]);
    claims = b64urlJson(parts[1]);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (header.alg !== "RS256") return { ok: false, reason: "algorithm" };
  const now = opts.now ?? Date.now();
  let keys: Jwk[];
  try {
    keys = await keysFor(pilot.teamDomain, opts.fetcher ?? ((u) => fetch(u)), now);
  } catch {
    return { ok: false, reason: "keys_unavailable" };
  }
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return { ok: false, reason: "unknown_key" };
  const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!valid) return { ok: false, reason: "signature" };
  if (claims.iss !== `https://${pilot.teamDomain}`) return { ok: false, reason: "issuer" };
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(pilot.audience)) return { ok: false, reason: "audience" };
  const sec = Math.floor(now / 1000);
  if (typeof claims.exp !== "number" || claims.exp < sec - 30) return { ok: false, reason: "expired" };
  if (typeof claims.nbf === "number" && claims.nbf > sec + 30) return { ok: false, reason: "not_yet_valid" };
  const email = (claims.email ?? "").toLowerCase();
  if (pilot.allowedEmails.length && !pilot.allowedEmails.includes(email)) return { ok: false, reason: "not_allowed" };
  return { ok: true, email };
}
