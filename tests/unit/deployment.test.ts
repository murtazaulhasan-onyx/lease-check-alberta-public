/**
 * Deployment boundary: configuration fails closed, the public deployment never accepts custom text,
 * and the pilot accepts it only with a verified Cloudflare Access identity and current consent.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import { ProviderError } from "../../src/lib/providers/types";
import { resetAccessKeyCache, verifyAccessToken } from "../../src/lib/server/access";
import { PILOT_CHECKLIST_VERSION, PILOT_CONSENT_VERSION, serverConfig } from "../../src/lib/server/config";
import { handleEstimate, handleReview } from "../../src/lib/server/handleReview";
import { resetRateLimiter } from "../../src/lib/server/rateLimit";
import { ALBERTA } from "./helpers";
import { approved } from "./approve";

const TEAM = "lease-check-test.cloudflareaccess.com";
const AUD = "a".repeat(64);
const pilotEnv = { LEASE_CHECK_DEPLOYMENT: "pilot", LEASE_CHECK_ACCESS_TEAM_DOMAIN: TEAM, LEASE_CHECK_ACCESS_AUD: AUD, LEASE_CHECK_RATE_LIMIT_PER_MIN: "100" };
const pages = [{ id: "a", rotation: 0, text: `${ALBERTA}\n1. Rent. Rent is $1,000 per month.\n2. Deposit. The security deposit is $1,500.` }];
const pilotBody = (consent: unknown = { version: PILOT_CONSENT_VERSION, syntheticAttested: true }) => JSON.stringify({ kind: "text", source: "paste", consent, pages });
const code = (r: { body: unknown }) => (r.body as { error?: { code: string } }).error?.code;

// ---- a locally generated signing key and a mocked Access certs endpoint ----
const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const newKey = async () =>
  (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
let keyPair: CryptoKeyPair;
let jwk: JsonWebKey;
async function sign(claims: Record<string, unknown>, kid = "k1", kp = keyPair) {
  const head = enc({ alg: "RS256", kid, typ: "JWT" });
  const body = enc(claims);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}
const fetcher = async (url: string) => {
  if (url !== `https://${TEAM}/cdn-cgi/access/certs`) throw new Error(`unexpected url ${url}`);
  return { ok: true, json: async () => ({ keys: [{ ...jwk, kid: "k1", alg: "RS256" }] }) };
};
const good = () => ({ iss: `https://${TEAM}`, aud: [AUD], email: "tester@example.com", exp: Math.floor(Date.now() / 1000) + 600 });

beforeEach(async () => {
  resetRateLimiter();
  resetAccessKeyCache();
  if (!keyPair) {
    keyPair = await newKey();
    jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  }
});

describe("configuration fails closed", () => {
  it.each([
    ["nothing set (production)", {}],
    ["unknown deployment", { LEASE_CHECK_DEPLOYMENT: "staging" }],
    ["pilot without Access settings", { LEASE_CHECK_DEPLOYMENT: "pilot" }],
    ["pilot with a malformed team domain", { ...pilotEnv, LEASE_CHECK_ACCESS_TEAM_DOMAIN: "evil.example.com" }],
    ["pilot with a malformed audience", { ...pilotEnv, LEASE_CHECK_ACCESS_AUD: "short" }],
  ])("%s -> public", (_n, env) => {
    const cfg = serverConfig(env as Record<string, string>, false);
    expect(cfg.deployment).toBe("public");
    expect(cfg.publicDemo).toBe(true);
  });
  it("refuses local mode on the Workers runtime, including the legacy flag", () => {
    expect(serverConfig({ LEASE_CHECK_DEPLOYMENT: "local" }, true).deployment).toBe("public");
    expect(serverConfig({ LEASE_CHECK_PUBLIC_DEMO: "false" }, true).deployment).toBe("public");
    expect(serverConfig({ NODE_ENV: "development" }, true).deployment).toBe("public");
  });
  it("allows local mode off Workers (dev server, start:local)", () => {
    expect(serverConfig({ NODE_ENV: "development" }, false).deployment).toBe("local");
    expect(serverConfig({ LEASE_CHECK_PUBLIC_DEMO: "false" }, false).deployment).toBe("local");
  });
  it("keeps real documents off in the pilot until the checklist version is recorded", () => {
    expect(serverConfig(pilotEnv, true).pilot?.realDocumentsApproved).toBe(false);
    expect(serverConfig({ ...pilotEnv, LEASE_CHECK_PILOT_REAL_DOCUMENTS: "true" }, true).pilot?.realDocumentsApproved).toBe(false);
    expect(serverConfig({ ...pilotEnv, LEASE_CHECK_PILOT_REAL_DOCUMENTS: PILOT_CHECKLIST_VERSION }, true).pilot?.realDocumentsApproved).toBe(true);
  });
});

describe("public deployment", () => {
  const pub = serverConfig({ LEASE_CHECK_DEPLOYMENT: "public", LEASE_CHECK_RATE_LIMIT_PER_MIN: "100" }, true);
  it("refuses custom text regardless of client parameters (consent, pilot consent, access header, mode, backup)", async () => {
    for (const consent of [true, { version: PILOT_CONSENT_VERSION, syntheticAttested: true }]) {
      const body = JSON.stringify({ kind: "text", source: "paste", consent, pages, mode: "full_corpus", fixtureBackup: true });
      const r = await handleReview(body, { clientKey: "t", accessToken: await sign(good()), verifyAccess: async () => ({ ok: true, email: "x" }) }, pub, createFixtureProvider());
      expect(r.status).toBe(403);
      expect(code(r)).toBe("public_mode_restricted");
    }
  });
  it("refuses custom text at the estimate endpoint too (no request is built for it)", async () => {
    const r = await handleEstimate(JSON.stringify({ kind: "text", source: "pdf", pages }), "t", pub, createFixtureProvider());
    expect(r.status).toBe(403);
    expect(code(r)).toBe("public_mode_restricted");
  });
  it("still analyzes samples, pinned to the baseline retrieval mode", async () => {
    const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02", mode: "full_corpus" }), "t", pub, createFixtureProvider());
    expect(r.status).toBe(200);
    expect((r.body as { result: { meta: { retrievalMode: string } } }).result.meta.retrievalMode).toBe("bm25");
  });
});

describe("pilot deployment", () => {
  const pilot = serverConfig(pilotEnv, true);
  const verifyAccess = (t: string | null | undefined) => verifyAccessToken(t, pilot.pilot!, { fetcher });
  const call = async (token: string | null, body = pilotBody()) => handleReview(body, { clientKey: "t", accessToken: token, verifyAccess }, pilot, createFixtureProvider());

  it("accepts custom text with a valid Access token, current consent and synthetic attestation", async () => {
    expect((await call(await sign(good()))).status).toBe(200);
  });
  it("estimates for custom text also require a verified Access identity", async () => {
    const body = JSON.stringify({ kind: "text", source: "photo", pages });
    expect((await handleEstimate(body, { clientKey: "t", accessToken: null, verifyAccess }, pilot, createFixtureProvider())).status).toBe(401);
    expect((await handleEstimate(body, { clientKey: "t", accessToken: await sign({ ...good(), aud: ["b".repeat(64)] }), verifyAccess }, pilot, createFixtureProvider())).status).toBe(401);
    expect((await handleEstimate(body, { clientKey: "t", accessToken: await sign(good()), verifyAccess }, pilot, createFixtureProvider())).status).toBe(200);
  });
  it("keeps accepting synthetic documents only: a review without the synthetic attestation is refused", async () => {
    const r = await call(await sign(good()), pilotBody({ version: PILOT_CONSENT_VERSION, syntheticAttested: false }));
    expect(code(r)).toBe("consent_required");
  });
  it("refuses requests with no token (e.g. direct workers.dev access that bypasses Access)", async () => {
    const r = await call(null);
    expect(r.status).toBe(401);
    expect(code(r)).toBe("access_required");
  });
  it.each([
    ["wrong audience", { aud: ["b".repeat(64)] }],
    ["wrong issuer", { iss: "https://other.cloudflareaccess.com" }],
    ["expired", { exp: Math.floor(Date.now() / 1000) - 3600 }],
  ])("refuses a token with %s", async (_n, patch) => {
    expect((await call(await sign({ ...good(), ...patch }))).status).toBe(401);
  });
  it("refuses a token signed by another key, a forged signature, and an unsigned token", async () => {
    expect((await call(await sign(good(), "k1", await newKey()))).status).toBe(401);
    const t = await sign(good());
    expect((await call(`${t.split(".").slice(0, 2).join(".")}.${"A".repeat(342)}`)).status).toBe(401);
    expect((await call(`${enc({ alg: "none", kid: "k1" })}.${enc(good())}.`)).status).toBe(401);
  });
  it("enforces the email allowlist when set", async () => {
    const cfg = serverConfig({ ...pilotEnv, LEASE_CHECK_PILOT_ALLOWED_EMAILS: "allowed@example.com" }, true);
    const v = (t: string | null | undefined) => verifyAccessToken(t, cfg.pilot!, { fetcher });
    expect((await handleReview(pilotBody(), { clientKey: "t", accessToken: await sign(good()), verifyAccess: v }, cfg, createFixtureProvider())).status).toBe(401);
    expect((await handleReview(pilotBody(), { clientKey: "t", accessToken: await sign({ ...good(), email: "Allowed@example.com" }), verifyAccess: v }, cfg, createFixtureProvider())).status).toBe(200);
  });
  it("requires the current consent version and, until approved, the synthetic attestation", async () => {
    const t = await sign(good());
    expect(code(await call(t, pilotBody(true)))).toBe("consent_required");
    expect(code(await call(t, pilotBody({ version: "pilot-consent-old", syntheticAttested: true })))).toBe("consent_required");
    expect(code(await call(t, pilotBody({ version: PILOT_CONSENT_VERSION })))).toBe("consent_required");
  });
});

describe("fixture backup is the user's labelled choice", () => {
  const local = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_RATE_LIMIT_PER_MIN: "100" }, false);
  it("records providerChoice and never claims a model ran", async () => {
    const live = { id: "anthropic" as const, model: "claude-opus-5-5", fixture: false, analyze: async (): Promise<never> => { throw new Error("must not be called"); } };
    const r = await handleReview(JSON.stringify({ kind: "sample", sampleId: "L02", fixtureBackup: true }), "t", local, live);
    const meta = (r.body as { result: { meta: { providerChoice: string; fixtureMode: boolean; provider: string } } }).result.meta;
    expect(meta.providerChoice).toBe("fixture_backup");
    expect(meta.fixtureMode).toBe(true);
    expect(meta.provider).toBe("fixture");
  });
  it("a live provider failure is reported as a failure, not replaced by fixture output", async () => {
    const down = { id: "anthropic" as const, model: "claude-sonnet-5-5", fixture: false, analyze: async (): Promise<never> => { throw new ProviderError("provider_unavailable", "down"); } };
    const ai = serverConfig({ LEASE_CHECK_DEPLOYMENT: "local", LEASE_CHECK_PROVIDER: "anthropic", LEASE_CHECK_RATE_LIMIT_PER_MIN: "100" }, false);
    const r = await handleReview(await approved({ kind: "sample", sampleId: "L02" }, ai, down), "t", ai, down);
    const result = (r.body as { result: { status: string; failure: { code: string }; findings: unknown[]; meta: { fixtureMode: boolean } } }).result;
    expect(result.status).toBe("failed");
    expect(result.failure.code).toBe("provider_unavailable");
    expect(result.findings).toHaveLength(0);
    expect(result.meta.fixtureMode).toBe(false);
  });
});
