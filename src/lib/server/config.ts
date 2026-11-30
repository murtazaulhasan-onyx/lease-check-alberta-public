import "server-only";
import { createAnthropicProvider, DEFAULT_MAX_TOKENS, DEFAULT_MODEL } from "../providers/anthropic";
import { createFixtureProvider } from "../providers/fixture";
import { PRICE_PER_MTOK } from "../providers/pricing";
import { ProviderError, type ReviewProvider } from "../providers/types";

/**
 * Deployment modes (LEASE_CHECK_DEPLOYMENT):
 *  - public: hosted course deployment. Built-in synthetic samples only; custom text is refused by
 *            the API whatever the client sends. The default whenever configuration is missing.
 *  - pilot:  hosted, access-controlled pilot. Custom text is accepted only from requests carrying
 *            a valid Cloudflare Access token for the configured team and application (verified
 *            in-app, so a direct workers.dev request without the token is refused), with the
 *            current consent version. Starts synthetic-only until the release gate is recorded.
 *  - local:  a developer machine (`next dev`, `npm run start:local`). All inputs enabled. Refused on
 *            the Workers runtime: a hosted environment can never be "local".
 * Anything missing or invalid fails closed to "public".
 */
export type Deployment = "public" | "pilot" | "local";

export interface PilotConfig {
  /** Cloudflare Access team domain, e.g. "myteam.cloudflareaccess.com". */
  teamDomain: string;
  /** Cloudflare Access application audience (AUD) tag. */
  audience: string;
  /** Optional allowlist of emails (lower-case). Empty = any identity Access admits. */
  allowedEmails: string[];
  /**
   * Real documents stay off until the release checklist is completed and this is set to the
   * checklist version (docs/PILOT_RELEASE_CHECKLIST.md). Until then, testers must attest that
   * each document is synthetic.
   */
  realDocumentsApproved: boolean;
}

export interface ServerConfig {
  deployment: Deployment;
  /** Derived: true when custom text is refused outright (public, or a misconfigured pilot). */
  publicDemo: boolean;
  /** Why the server chose this deployment (shown in run details, never secrets). */
  deploymentNote: string;
  pilot: PilotConfig | null;
  providerId: "fixture" | "anthropic";
  model: string;
  rateLimitPerMin: number;
  dailyCap: number;
  timeoutMs: number;
  /**
   * Course demo: every review request (samples included) needs a verified Cloudflare Access token.
   * Null when not required. If required but misconfigured, `accessMisconfigured` is true and every
   * review is refused (fail closed).
   */
  requireAccess: { teamDomain: string; audience: string; allowedEmails: string[] } | null;
  accessMisconfigured: boolean;
  /** Cost caps for model calls. */
  ai: {
    /** False when the model must not be called here (hosted Worker without access control). */
    allowed: boolean;
    disabledReason?: string;
    maxTokens: number;
    sdkMaxRetries: number;
    maxAttempts: number;
    maxInputTokens: number;
    fallbacks: boolean;
    effort: string;
    /**
     * Per-review ceiling in USD for the maximum budget of one paid review (input upper bound +
     * full output allowance, times attempts). Default: exactly what the token caps imply, so it
     * never raises the approved ceiling. LEASE_CHECK_MAX_REVIEW_USD may lower it, or raise it only
     * with the owner's separate approval (e.g. US$1-2 for longer documents in the pilot).
     */
    capUsd: number;
  };
  /**
   * Review quota that holds across Worker instances (D1). Required on Workers whenever the model is
   * enabled; null = no shared quota (local machine).
   */
  globalQuota: { total: number; daily: number } | null;
}

export const PILOT_CONSENT_VERSION = "pilot-consent-2026-11-20.1";
export const PILOT_CHECKLIST_VERSION = "pilot-checklist-2026-11-20.1";

const int = (v: string | undefined, d: number, min: number, max: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

/** True on the Cloudflare Workers runtime (hosted, or the local Workers preview). */
export function onWorkersRuntime(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

const ACCESS_TEAM = /^[a-z0-9-]+\.cloudflareaccess\.com$/;
const ACCESS_AUD = /^[a-f0-9]{32,128}$/i;

export function serverConfig(env: Record<string, string | undefined> = process.env, workers = onWorkersRuntime()): ServerConfig {
  const providerId = env.LEASE_CHECK_PROVIDER === "anthropic" ? "anthropic" : "fixture";
  const teamDomainRaw = (env.LEASE_CHECK_ACCESS_TEAM_DOMAIN ?? "").trim().toLowerCase();
  const audienceRaw = (env.LEASE_CHECK_ACCESS_AUD ?? "").trim();
  const accessValid = ACCESS_TEAM.test(teamDomainRaw) && ACCESS_AUD.test(audienceRaw);
  const allowedEmails = (env.LEASE_CHECK_PILOT_ALLOWED_EMAILS ?? env.LEASE_CHECK_ALLOWED_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  let requested = (env.LEASE_CHECK_DEPLOYMENT ?? "").trim().toLowerCase();
  // Backward compatibility: LEASE_CHECK_PUBLIC_DEMO=false meant local mode.
  if (!requested && env.LEASE_CHECK_PUBLIC_DEMO === "false") requested = "local";
  if (!requested && env.LEASE_CHECK_PUBLIC_DEMO === "true") requested = "public";
  if (!requested && env.NODE_ENV === "development") requested = "local";

  let deployment: Deployment = "public";
  let note = "Public (default).";
  let pilot: PilotConfig | null = null;
  if (requested === "local") {
    // No override: anything running on Workers is treated as hosted.
    if (workers) note = "Local mode was requested on the Workers runtime and refused; running public.";
    else {
      deployment = "local";
      note = "Local mode.";
    }
  } else if (requested === "pilot") {
    if (accessValid) {
      deployment = "pilot";
      pilot = {
        teamDomain: teamDomainRaw,
        audience: audienceRaw,
        allowedEmails,
        realDocumentsApproved: env.LEASE_CHECK_PILOT_REAL_DOCUMENTS === PILOT_CHECKLIST_VERSION,
      };
      note = "Access-controlled pilot.";
    } else note = "Pilot mode was requested without a valid Access team domain and audience; running public.";
  } else if (requested && requested !== "public") note = `Unknown deployment "${requested.slice(0, 20)}"; running public.`;

  // Access required for every review (course demo). Misconfiguration fails closed.
  const wantAccess = env.LEASE_CHECK_REQUIRE_ACCESS === "true";
  // Invite-only: an explicit email allowlist is required in addition to Cloudflare Access, so a
  // permissive Access policy alone can never open paid reviews. Set the team domain, AUD and the
  // allowlist as Worker secrets (they stay out of Git).
  const accessComplete = accessValid && allowedEmails.length > 0 && allowedEmails.every((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  const requireAccess = wantAccess && accessComplete ? { teamDomain: teamDomainRaw, audience: audienceRaw, allowedEmails } : null;
  const accessMisconfigured = wantAccess && !accessComplete;
  if (accessMisconfigured) note += " Access is required but the team domain, audience or email allowlist is missing: every review is refused.";

  // Quota shared across Worker instances (D1). Only meaningful on Workers.
  const quotaTotal = int(env.LEASE_CHECK_GLOBAL_QUOTA_TOTAL, 0, 0, 100_000);
  const quotaDaily = int(env.LEASE_CHECK_GLOBAL_QUOTA_DAILY, 0, 0, 100_000);
  const globalQuota = quotaTotal > 0 || quotaDaily > 0 ? { total: quotaTotal || 100_000, daily: quotaDaily || 100_000 } : null;

  // The model may run on a hosted Worker only behind verified access and a shared quota. The
  // public course Worker can therefore never spend money, even if a key is added by mistake.
  let allowed = true;
  let disabledReason: string | undefined;
  if (providerId === "anthropic" && workers) {
    if (!(requireAccess || deployment === "pilot")) {
      allowed = false;
      disabledReason = "AI analysis is disabled on this hosted deployment because it is not access-controlled.";
    } else if (!globalQuota) {
      allowed = false;
      disabledReason = "AI analysis is disabled on this hosted deployment because no shared review quota is configured.";
    }
  }

  const model = providerId === "anthropic" ? env.ANTHROPIC_MODEL || DEFAULT_MODEL : "fixture-heuristic-v1";
  const maxTokens = int(env.ANTHROPIC_MAX_TOKENS, DEFAULT_MAX_TOKENS, 1_000, 32_000);
  const maxAttempts = int(env.LEASE_CHECK_MAX_ATTEMPTS, workers ? 1 : 2, 1, 2);
  const maxInputTokens = int(env.LEASE_CHECK_MAX_INPUT_TOKENS, 30_000, 2_000, 200_000);
  const price = PRICE_PER_MTOK[model];
  const derivedCap = price ? ((maxInputTokens * price.input + maxTokens * price.output) / 1e6) * maxAttempts : 0;
  const capEnv = Number.parseFloat(env.LEASE_CHECK_MAX_REVIEW_USD ?? "");
  const capUsd = Number.isFinite(capEnv) && capEnv > 0 ? Math.min(capEnv, 5) : derivedCap;

  return {
    deployment,
    publicDemo: deployment === "public",
    deploymentNote: note,
    pilot,
    providerId,
    model,
    rateLimitPerMin: int(env.LEASE_CHECK_RATE_LIMIT_PER_MIN, 10, 1, 120),
    dailyCap: int(env.LEASE_CHECK_DAILY_REVIEW_CAP, 200, 1, 10_000),
    timeoutMs: int(env.LEASE_CHECK_TIMEOUT_MS, 45_000, 5_000, 120_000),
    requireAccess,
    accessMisconfigured,
    ai: {
      allowed,
      disabledReason,
      maxTokens,
      sdkMaxRetries: int(env.ANTHROPIC_SDK_MAX_RETRIES, workers ? 0 : 1, 0, 2),
      maxAttempts,
      maxInputTokens,
      capUsd,
      fallbacks: env.ANTHROPIC_FALLBACKS ? env.ANTHROPIC_FALLBACKS !== "off" : !workers,
      effort: env.ANTHROPIC_EFFORT || "medium",
    },
    globalQuota,
  };
}

export function serverProvider(cfg: ServerConfig, opts: { forceFixture?: boolean } = {}): ReviewProvider {
  if (cfg.providerId === "anthropic" && !opts.forceFixture) {
    if (!cfg.ai.allowed)
      return {
        id: "anthropic",
        model: cfg.model,
        fixture: false,
        async analyze() {
          throw new ProviderError("provider_unavailable", cfg.ai.disabledReason ?? "AI analysis is disabled here.");
        },
      };
    return createAnthropicProvider({
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: cfg.model,
      effort: cfg.ai.effort,
      maxTokens: cfg.ai.maxTokens,
      sdkMaxRetries: cfg.ai.sdkMaxRetries,
      maxInputTokens: cfg.ai.maxInputTokens,
      fallbacks: cfg.ai.fallbacks,
    });
  }
  return createFixtureProvider();
}

/** Public, non-secret description used by the UI and privacy notice. */
export function publicConfig(cfg: ServerConfig) {
  return {
    deployment: cfg.deployment,
    publicDemo: cfg.publicDemo,
    customInput: cfg.deployment !== "public",
    pilot: cfg.pilot ? { consentVersion: PILOT_CONSENT_VERSION, syntheticOnly: !cfg.pilot.realDocumentsApproved } : null,
    provider: cfg.providerId,
    model: cfg.model,
    fixtureMode: cfg.providerId === "fixture",
    providerConfigured: cfg.providerId === "fixture" || (!!process.env.ANTHROPIC_API_KEY && cfg.ai.allowed),
    accessRequired: !!cfg.requireAccess,
  };
}
export type PublicConfig = ReturnType<typeof publicConfig>;
