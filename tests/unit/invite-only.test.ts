/**
 * Invite-only hosted demo: the review endpoint verifies the Cloudflare Access token (signature,
 * issuer, audience, expiry) AND an explicit email allowlist before reserving quota or calling the
 * model. Missing configuration denies every review.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import type { ReviewProvider } from "../../src/lib/providers/types";
import { resetAccessKeyCache, verifyAccessToken } from "../../src/lib/server/access";
import { serverConfig } from "../../src/lib/server/config";
import { handleReview } from "../../src/lib/server/handleReview";
import { resetRateLimiter } from "../../src/lib/server/rateLimit";
import { approved } from "./approve";

const TEAM = "lease-check-test.cloudflareaccess.com";
const AUD = "c".repeat(64);
const INVITED = "owner@example.com"; // placeholder: the real allowlist is a Worker secret, never in Git
const demoEnv = {
  LEASE_CHECK_DEPLOYMENT: "public",
  LEASE_CHECK_PROVIDER: "anthropic",
  LEASE_CHECK_REQUIRE_ACCESS: "true",
  LEASE_CHECK_ACCESS_TEAM_DOMAIN: TEAM,
  LEASE_CHECK_ACCESS_AUD: AUD,
  LEASE_CHECK_ALLOWED_EMAILS: INVITED,
  LEASE_CHECK_GLOBAL_QUOTA_TOTAL: "10",
  LEASE_CHECK_GLOBAL_QUOTA_DAILY: "10",
  LEASE_CHECK_RATE_LIMIT_PER_MIN: "100",
};
const sample = JSON.stringify({ kind: "sample", sampleId: "L02" });

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const newKey = async () =>
  (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
let kp: CryptoKeyPair;
let jwk: JsonWebKey;
async function token(claims: Record<string, unknown>, key = kp) {
  const h = enc({ alg: "RS256", kid: "k1" });
  const b = enc(claims);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key.privateKey, new TextEncoder().encode(`${h}.${b}`));
  return `${h}.${b}.${Buffer.from(sig).toString("base64url")}`;
}
const claims = (over: Record<string, unknown> = {}) => ({ iss: `https://${TEAM}`, aud: [AUD], email: INVITED, exp: Math.floor(Date.now() / 1000) + 600, ...over });
const fetcher = async () => ({ ok: true, json: async () => ({ keys: [{ ...jwk, kid: "k1", alg: "RS256" }] }) });

function harness(env: Record<string, string> = demoEnv) {
  const cfg = serverConfig(env, true);
  const counters = { quota: 0, model: 0 };
  const fixture = createFixtureProvider();
  const model: ReviewProvider = { id: "anthropic", model: "claude-sonnet-5-5", fixture: false, analyze: async (...a) => (counters.model++, fixture.analyze(...a)) };
  const call = (accessToken: string | null, body = sample) =>
    handleReview(
      body,
      {
        clientKey: "t",
        accessToken,
        verifyAccess: (t) => verifyAccessToken(t, { ...cfg.requireAccess!, realDocumentsApproved: false }, { fetcher }),
        reserveQuota: async () => (counters.quota++, { ok: true }),
      },
      cfg,
      model,
    );
  return { cfg, counters, call };
}

beforeEach(async () => {
  resetRateLimiter();
  resetAccessKeyCache();
  if (!kp) {
    kp = await newKey();
    jwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
  }
});

describe("invite-only review endpoint", () => {
  it("the invited account runs a review: quota reserved once, model called once", async () => {
    const h = harness();
    const t = await token(claims({ email: "Owner@Example.com" }));
    const verifyAccess = (x: string | null | undefined) => verifyAccessToken(x, { ...h.cfg.requireAccess!, realDocumentsApproved: false }, { fetcher });
    const body = await approved({ kind: "sample", sampleId: "L02" }, h.cfg, { id: "anthropic", model: "claude-sonnet-5-5", fixture: false, analyze: async () => ({ raw: null, usage: {}, model: "x" }) }, { accessToken: t, verifyAccess });
    const r = await h.call(t, body);
    expect(r.status).toBe(200);
    expect(h.counters).toEqual({ quota: 1, model: 1 });
  });

  it.each([
    ["signed out (no token; e.g. direct Worker or preview URL)", async () => null],
    ["a disallowed account", async () => token(claims({ email: "someone-else@example.com" }))],
    ["an expired token", async () => token(claims({ exp: Math.floor(Date.now() / 1000) - 600 }))],
    ["a token for another Access application", async () => token(claims({ aud: ["d".repeat(64)] }))],
    ["a token from another team", async () => token(claims({ iss: "https://other.cloudflareaccess.com" }))],
    ["a token signed by another key", async () => token(claims(), await newKey())],
    ["a malformed token", async () => "not.a.jwt"],
  ])("denies %s before reserving quota or calling the model", async (_n, make) => {
    const h = harness();
    const r = await h.call(await make());
    expect(r.status).toBe(401);
    expect(h.counters).toEqual({ quota: 0, model: 0 });
  });

  it("denies every review when the allowlist is missing (Access alone is not enough)", async () => {
    const env: Record<string, string> = { ...demoEnv, LEASE_CHECK_ALLOWED_EMAILS: "" };
    const h = harness(env);
    expect(h.cfg.requireAccess).toBeNull();
    expect(h.cfg.accessMisconfigured).toBe(true);
    expect(h.cfg.ai.allowed).toBe(false);
    const r = await handleReview(sample, { clientKey: "t", accessToken: await token(claims()) }, h.cfg, createFixtureProvider());
    expect(r.status).toBe(503);
  });

  it("denies every review when the team domain or audience is missing", () => {
    for (const k of ["LEASE_CHECK_ACCESS_TEAM_DOMAIN", "LEASE_CHECK_ACCESS_AUD"]) {
      const cfg = serverConfig({ ...demoEnv, [k]: "" }, true);
      expect(cfg.accessMisconfigured).toBe(true);
      expect(cfg.ai.allowed).toBe(false);
    }
  });

  it("an invited account still cannot send custom text to the synthetic-only demo", async () => {
    const h = harness();
    const body = JSON.stringify({ kind: "text", source: "paste", consent: true, pages: [{ id: "a", rotation: 0, text: "Calgary, Alberta. 1. Rent. Rent is $1 per month." }] });
    const r = await h.call(await token(claims()), body);
    expect(r.status).toBe(403);
    expect(h.counters).toEqual({ quota: 0, model: 0 });
  });
});
