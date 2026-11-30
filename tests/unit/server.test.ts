import { beforeEach, describe, expect, it } from "vitest";
import { confirmationDigest } from "../../src/lib/confirmation";
import { createFixtureProvider } from "../../src/lib/providers/fixture";
import { handleReview } from "../../src/lib/server/handleReview";
import { resetRateLimiter } from "../../src/lib/server/rateLimit";
import { serverConfig, type ServerConfig } from "../../src/lib/server/config";
import { ALBERTA } from "./helpers";

const base = { LEASE_CHECK_RATE_LIMIT_PER_MIN: "100", LEASE_CHECK_TIMEOUT_MS: "5000" };
const local: ServerConfig = serverConfig({ ...base, LEASE_CHECK_DEPLOYMENT: "local" }, false);
const pub: ServerConfig = serverConfig({ ...base, LEASE_CHECK_DEPLOYMENT: "public" }, false);
const call = (body: unknown, cfg = local) => handleReview(typeof body === "string" ? body : JSON.stringify(body), "test", cfg, createFixtureProvider());
type P = { id: string; rotation: number; text: string };
const pages: P[] = [
  { id: "a", rotation: 0, text: `${ALBERTA}\n1. Rent. Rent is $1,000 per month.` },
  { id: "b", rotation: 90, text: "2. Security Deposit. The Tenant will pay a security deposit of $1,500." },
];
const code = (r: { body: unknown }) => (r.body as { error?: { code: string } }).error?.code;

beforeEach(() => resetRateLimiter());

describe("public demo boundary", () => {
  it("analyzes built-in samples", async () => {
    expect((await call({ kind: "sample", sampleId: "L02" }, pub)).status).toBe(200);
  });
  it("refuses custom text at the server even if the UI is bypassed", async () => {
    const r = await call({ kind: "text", source: "paste", consent: true, pages }, pub);
    expect(r.status).toBe(403);
    expect(code(r)).toBe("public_mode_restricted");
  });
  it("rejects unknown samples", async () => {
    expect((await call({ kind: "sample", sampleId: "REAL-1" }, pub)).status).toBe(404);
  });
});

describe("photo confirmation gate at the analysis entry point", () => {
  it("rejects photo transcripts without confirmation", async () => {
    const r = await call({ kind: "text", source: "photo", consent: true, pages });
    expect(r.status).toBe(409);
    expect(code(r)).toBe("confirmation_required");
  });
  it("accepts a matching confirmation digest", async () => {
    const digest = await confirmationDigest(pages);
    expect((await call({ kind: "text", source: "photo", consent: true, pages, confirmation: { confirmed: true, digest } })).status).toBe(200);
  });
  const changes: [string, (p: P[]) => P[]][] = [
    ["transcript edit", (p) => [{ ...p[0], text: p[0].text + " " }, p[1]]],
    ["page order change", (p) => [p[1], p[0]]],
    ["rotation", (p) => [p[0], { ...p[1], rotation: 180 }]],
    ["replaced photo", (p) => [p[0], { ...p[1], id: "c" }]],
    ["removed page", (p) => [p[0]]],
  ];
  it.each(changes)("invalidates confirmation after a %s", async (_n, change) => {
    const digest = await confirmationDigest(pages);
    expect((await call({ kind: "text", source: "photo", consent: true, pages: change(pages), confirmation: { confirmed: true, digest } })).status).toBe(409);
  });
  it("rejects confirmed=false even with a valid digest", async () => {
    const digest = await confirmationDigest(pages);
    expect((await call({ kind: "text", source: "photo", consent: true, pages, confirmation: { confirmed: false, digest } })).status).toBe(409);
  });
});

describe("input limits and abuse controls", () => {
  it("requires consent", async () => {
    expect((await call({ kind: "text", source: "paste", pages })).status).toBe(400);
  });
  it("rejects oversized requests", async () => {
    expect((await call(JSON.stringify({ kind: "text", source: "paste", consent: true, pages: [{ id: "x", rotation: 0, text: "a".repeat(300_000) }] }))).status).toBe(413);
  });
  it("rejects too many characters in total", async () => {
    const big = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, rotation: 0, text: "a".repeat(19_000) }));
    expect((await call({ kind: "text", source: "paste", consent: true, pages: big })).status).toBe(413);
  });
  it("rejects too many pages and malformed JSON", async () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ id: `p${i}`, rotation: 0, text: "x" }));
    expect((await call({ kind: "text", source: "paste", consent: true, pages: many })).status).toBe(400);
    expect((await call("{not json")).status).toBe(400);
  });
  it("rate limits per client", async () => {
    const cfg = { ...local, rateLimitPerMin: 2 };
    expect((await call({ kind: "sample", sampleId: "L01" }, cfg)).status).toBe(200);
    expect((await call({ kind: "sample", sampleId: "L01" }, cfg)).status).toBe(200);
    expect((await call({ kind: "sample", sampleId: "L01" }, cfg)).status).toBe(429);
  });
});
