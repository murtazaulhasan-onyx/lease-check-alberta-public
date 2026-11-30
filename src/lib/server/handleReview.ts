import "server-only";
import { z } from "zod";
import { LEASE_BY_ID } from "../../fixtures/leases";
import { partialDisclosure, type ApprovalSelection } from "../approval";
import { digestOfPageDigests, pageDigest } from "../confirmation";
import { estimateReview, suggestFittingSelections, type CostSettings } from "../estimate";
import { LIMITS } from "../limits";
import { runReview } from "../pipeline";
import { createFixtureProvider } from "../providers/fixture";
import type { ReviewProvider } from "../providers/types";
import { isSupportedJurisdiction } from "../jurisdictions";
import { normalizeMode } from "../retrieval";
import type { FailureCode, LeasePage, RetrievalMode } from "../types";
import { verifyAccessToken, type AccessResult } from "./access";
import { PILOT_CONSENT_VERSION, type ServerConfig } from "./config";
import { memoryIdempotency, type IdempotencyStore } from "./idempotency";
import { checkRate } from "./rateLimit";

const Page = z.object({
  id: z.string().max(64),
  rotation: z.number().int().min(-720).max(720).default(0),
  text: z.string().max(LIMITS.maxCharsPerPage),
  /** Original page number in the document (kept in findings). Defaults to the position. */
  number: z.number().int().min(1).max(500).optional(),
});
const Mode = z.enum(["bm25", "curated_all", "full_corpus", "section", "full_act"]).optional();
/** Optional; defaults to Alberta, the only supported jurisdiction. */
const Juris = z.string().max(8).optional();
const Approval = z.object({
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  maxBudgetUsd: z.number().min(0).max(10),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
});
const PageNumbers = z.array(z.number().int().min(1).max(500)).min(1).max(LIMITS.maxPages);

export const ReviewRequest = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("sample"),
    sampleId: z.string().max(16),
    /** Optional selection of the sample's pages (original numbers). Default: all pages. */
    pageNumbers: PageNumbers.optional(),
    mode: Mode,
    fixtureBackup: z.boolean().optional(),
    jurisdiction: Juris,
    approval: Approval.optional(),
  }),
  z.object({
    kind: z.literal("text"),
    source: z.enum(["paste", "pdf", "photo"]),
    pages: z.array(Page).min(1).max(LIMITS.maxPages),
    /** Total pages in the source document, when only some are sent. */
    totalPages: z.number().int().min(1).max(500).optional(),
    /** Local mode: `true`. Pilot: the consent version shown, plus the synthetic attestation while required. */
    consent: z.union([z.literal(true), z.object({ version: z.string().max(64), syntheticAttested: z.boolean().optional() })]),
    confirmation: z
      .object({ confirmed: z.boolean(), digest: z.string().regex(/^[0-9a-f]{64}$/), pageDigests: z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(LIMITS.maxPages).optional() })
      .optional(),
    mode: Mode,
    fixtureBackup: z.boolean().optional(),
    jurisdiction: Juris,
    approval: Approval.optional(),
  }),
]);
export const EstimateRequest = z.discriminatedUnion("kind", [
  ReviewRequest.options[0].omit({ approval: true, fixtureBackup: true }),
  ReviewRequest.options[1].omit({ approval: true, fixtureBackup: true }).extend({
    // Estimates happen before consent and before the photo confirmation is re-checked.
    consent: z.union([z.literal(true), z.object({ version: z.string().max(64), syntheticAttested: z.boolean().optional() })]).optional(),
  }),
]);

export interface HandlerResult {
  status: number;
  body: unknown;
}

export interface RequestContext {
  clientKey: string;
  /** Value of the Cf-Access-Jwt-Assertion header, if any. */
  accessToken?: string | null;
  /** Test seam for Access verification. */
  verifyAccess?: (token: string | null | undefined) => Promise<AccessResult>;
  /**
   * Reserve one paid review against the quota shared across instances. Absent = no shared quota
   * available here (the review is refused when the configuration requires one).
   */
  reserveQuota?: () => Promise<{ ok: true } | { ok: false; reason: string }>;
  /** One paid analysis per approval (memory locally; D1 when hosted). */
  idempotency?: IdempotencyStore;
}

const fail = (status: number, code: FailureCode, message: string, extra?: Record<string, unknown>): HandlerResult => ({ status, body: { error: { code, message, ...extra } } });

interface Intake {
  pages: LeasePage[];
  totalPages: number;
  selection: ApprovalSelection;
  mode: RetrievalMode;
  /** Rebuild the selection/pages for a subset (used for over-limit suggestions). */
  subset: (keep: LeasePage[]) => ApprovalSelection;
}

/**
 * Shared intake for estimates and reviews: parse, jurisdiction, access, deployment boundary,
 * limits, consent (reviews only) and photo confirmation (reviews only). Never logs content.
 */
async function intake(rawBody: string, c: RequestContext, cfg: ServerConfig, purpose: "review" | "estimate") {
  if (new TextEncoder().encode(rawBody).length > LIMITS.maxRequestBytes) return { error: fail(413, "input_rejected", "The request is too large.") };
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { error: fail(400, "input_rejected", "The request was not valid JSON.") };
  }
  const parsed = (purpose === "review" ? ReviewRequest : EstimateRequest).safeParse(json);
  if (!parsed.success) return { error: fail(400, "input_rejected", "The request didn't match the expected format or limits.") };
  const req = parsed.data as z.infer<typeof ReviewRequest>;

  // ---- jurisdiction: Alberta only in this release (checked before anything else is done) ----
  if (!isSupportedJurisdiction(req.jurisdiction))
    return { error: fail(422, "jurisdiction_unsupported", "Lease Check only supports Alberta residential leases so far. Other provinces' laws have not been verified.") };

  // ---- invite-only deployments: verified access for every request, samples included ----
  if (cfg.accessMisconfigured) return { error: fail(503, "demo_not_configured", "This demo isn't configured yet.") };
  if (cfg.requireAccess) {
    const ra = cfg.requireAccess;
    const verify = c.verifyAccess ?? ((t) => verifyAccessToken(t, { ...ra, realDocumentsApproved: false }));
    if (!(await verify(c.accessToken)).ok) return { error: fail(401, "access_required", "Sign in through the demo's access page to run a review.") };
  }

  const mode: RetrievalMode = cfg.deployment === "public" ? "bm25" : normalizeMode(req.mode);

  if (req.kind === "sample") {
    const sample = LEASE_BY_ID[req.sampleId];
    if (!sample) return { error: fail(404, "input_rejected", "Unknown sample.") };
    const all = sample.pages.map((text, i) => ({ number: i + 1, text }));
    const nums = req.pageNumbers ?? all.map((p) => p.number);
    if (nums.some((n, i) => n > all.length || (i > 0 && n <= nums[i - 1]))) return { error: fail(400, "input_rejected", "Choose sample pages in order, without repeats.") };
    const pages = nums.map((n) => all[n - 1]);
    const sel = (keep: LeasePage[]): ApprovalSelection => ({ kind: "sample", sampleId: req.sampleId, pageNumbers: keep.map((p) => p.number) });
    return { ok: { pages, totalPages: all.length, selection: sel(pages), mode, subset: sel } satisfies Intake, req };
  }

  // ---- deployment boundary for custom text ----
  if (cfg.deployment === "public") return { error: fail(403, "public_mode_restricted", "This public demo analyzes built-in synthetic samples only. Run the app locally to review your own lease.") };
  if (cfg.deployment === "pilot") {
    if (!cfg.pilot) return { error: fail(403, "public_mode_restricted", "The pilot is not configured.") };
    const verify = c.verifyAccess ?? ((t) => verifyAccessToken(t, cfg.pilot!));
    const access = await verify(c.accessToken);
    if (!access.ok) return { error: fail(401, "access_required", "Sign in through the pilot's access page to use your own document.") };
    if (purpose === "review") {
      if (req.consent === true || req.consent.version !== PILOT_CONSENT_VERSION)
        return { error: fail(400, "consent_required", "Please read and accept the current pilot notice before analysis.") };
      if (!cfg.pilot.realDocumentsApproved && req.consent.syntheticAttested !== true)
        return { error: fail(400, "consent_required", "This pilot accepts synthetic test documents only. Confirm the document is synthetic.") };
    }
  } else if (purpose === "review" && req.consent !== true) return { error: fail(400, "consent_required", "Consent is required.") };

  const total = req.pages.reduce((n, p) => n + p.text.length, 0);
  if (total > LIMITS.maxTotalChars) return { error: fail(413, "input_rejected", `Lease text is limited to ${LIMITS.maxTotalChars.toLocaleString()} characters per review.`) };
  if (!req.pages.some((p) => p.text.trim().length > 0)) return { error: fail(400, "input_rejected", "No lease text was provided.") };
  const numbers = req.pages.map((p, i) => p.number ?? i + 1);
  if (numbers.some((n, i) => i > 0 && n <= numbers[i - 1])) return { error: fail(400, "input_rejected", "Pages must be in their original order without repeats.") };
  const totalPages = Math.max(req.totalPages ?? 0, numbers[numbers.length - 1]);

  if (purpose === "review" && req.source === "photo") {
    const cf = req.confirmation;
    if (!cf?.confirmed) return { error: fail(409, "confirmation_required", "Confirm that you compared the transcript with the photos before analysis.") };
    const stale = fail(409, "confirmation_required", "The transcript, page order or photos changed after confirmation. Please review and confirm again.");
    if (cf.pageDigests) {
      // A subset of confirmed pages: each must be unchanged and in its confirmed position.
      if ((await digestOfPageDigests(cf.pageDigests)) !== cf.digest) return { error: stale };
      for (let i = 0; i < req.pages.length; i++) {
        const n = numbers[i];
        if (n > cf.pageDigests.length || (await pageDigest(req.pages[i], n)) !== cf.pageDigests[n - 1]) return { error: stale };
      }
    } else {
      const all = await Promise.all(req.pages.map((p, i) => pageDigest(p, i + 1)));
      if ((await digestOfPageDigests(all)) !== cf.digest) return { error: stale };
    }
  }
  const textPages = req.pages.map((p, i) => ({ ...p, number: numbers[i] }));
  const byNumber = new Map(textPages.map((p) => [p.number, p]));
  const sel = (keep: LeasePage[]): ApprovalSelection => ({
    kind: "text",
    pages: keep.map((k) => {
      const p = byNumber.get(k.number)!;
      return { number: p.number, id: p.id, rotation: p.rotation, text: p.text };
    }),
  });
  const pages = textPages.map((p) => ({ number: p.number, text: p.text }));
  return { ok: { pages, totalPages, selection: sel(pages), mode, subset: sel } satisfies Intake, req };
}

export function costSettings(cfg: ServerConfig, provider: ReviewProvider, mode: RetrievalMode): CostSettings {
  return {
    fixture: provider.fixture,
    provider: provider.id,
    model: provider.model,
    mode,
    maxOutputTokens: cfg.ai.maxTokens,
    maxInputTokens: cfg.ai.maxInputTokens,
    attempts: provider.fixture ? 1 : cfg.ai.maxAttempts,
    capUsd: cfg.ai.capUsd,
  };
}

/** Cost estimate for a selection. No model call, no quota, no idempotency claim. */
export async function handleEstimate(rawBody: string, ctx: RequestContext | string, cfg: ServerConfig, provider: ReviewProvider): Promise<HandlerResult> {
  const c: RequestContext = typeof ctx === "string" ? { clientKey: ctx } : ctx;
  const r = await intake(rawBody, c, cfg, "estimate");
  if ("error" in r) return r.error!;
  const { pages, totalPages, selection, mode, subset } = r.ok;
  const s = costSettings(cfg, provider, mode);
  const est = await estimateReview(pages, totalPages, selection, s);
  const suggestions = est.fits ? [] : await suggestFittingSelections(pages, totalPages, (keep) => subset(keep), s);
  return { status: 200, body: { estimate: est, suggestions } };
}

/**
 * The analysis entry point. Enforces, independently of the UI: the deployment boundary (public:
 * samples only; pilot: verified Access identity and current consent), size limits, consent, photo
 * confirmation, and for paid reviews an approval bound to the exact selection and cost
 * configuration, an idempotency claim and the shared quota — in that order, so preview,
 * estimation, cancellation and over-limit requests never consume a paid-review slot.
 * Never logs request bodies, lease text, prompts or responses.
 */
export async function handleReview(rawBody: string, ctx: RequestContext | string, cfg: ServerConfig, provider: ReviewProvider): Promise<HandlerResult> {
  const c: RequestContext = typeof ctx === "string" ? { clientKey: ctx } : ctx;
  const r = await intake(rawBody, c, cfg, "review");
  if ("error" in r) return r.error!;
  const { pages, totalPages, selection, mode, subset } = r.ok;
  const req = r.req;

  const rate = checkRate(c.clientKey, cfg.rateLimitPerMin, cfg.dailyCap);
  if (!rate.ok) return fail(429, "rate_limited", rate.reason);

  // The user may explicitly choose the offline fixture backup (e.g. after a live failure). It is
  // labeled as their choice and is never substituted silently.
  const backup = req.fixtureBackup === true && !provider.fixture;
  const used = backup ? createFixtureProvider() : provider;

  // ---- paid reviews: approval bound to this exact selection and cost configuration ----
  if (!used.fixture && cfg.ai.allowed) {
    const est = await estimateReview(pages, totalPages, selection, costSettings(cfg, used, mode));
    if (!est.fits) {
      const suggestions = await suggestFittingSelections(pages, totalPages, (keep) => subset(keep), costSettings(cfg, used, mode));
      return fail(422, "over_limit", est.reason ?? "This selection is over the per-review limit.", { suggestions });
    }
    if (est.sendsToAnthropic) {
      const a = req.approval;
      if (!a) return fail(400, "approval_required", "Approve the cost estimate before a paid analysis.");
      if (a.digest !== est.approval.digest)
        return fail(409, "approval_stale", "The pages, text or cost settings changed after you approved. Review the new estimate and approve again.");
      if (est.maxBudgetUsd > a.maxBudgetUsd + 1e-9) return fail(409, "approval_stale", "The maximum cost is higher than the amount you approved. Review the new estimate.");
      const store = c.idempotency ?? memoryIdempotency;
      if (!(await store.claim(a.idempotencyKey))) return fail(409, "duplicate_request", "This approved analysis has already been started. Wait for its result.");
    }
  }

  // ---- shared paid-review quota (holds across Worker instances) ----
  if (!used.fixture && cfg.globalQuota && cfg.ai.allowed) {
    if (!c.reserveQuota) return fail(503, "demo_not_configured", "The review quota for this demo isn't available, so AI reviews are paused.");
    const q = await c.reserveQuota();
    if (!q.ok) return fail(429, "quota_exhausted", q.reason);
  }

  try {
    const result = await runReview(pages, { provider: used, mode, timeoutMs: cfg.timeoutMs, maxAttempts: used.fixture ? 2 : cfg.ai.maxAttempts });
    result.meta.providerChoice = backup ? "fixture_backup" : "configured";
    result.meta.jurisdiction = "AB";
    result.meta.pages = { reviewed: pages.map((p) => p.number), total: totalPages };
    const partial = partialDisclosure(result.meta.pages);
    if (partial) result.notices.unshift(`${partial} This is not an assessment of the whole lease.`);
    return { status: 200, body: { result } };
  } catch {
    console.error("review: unexpected pipeline error"); // no payload, by design
    return fail(500, "provider_error", "The review couldn't be completed.");
  }
}
