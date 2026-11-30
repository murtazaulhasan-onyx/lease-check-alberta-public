"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicConfig } from "@/lib/server/config";
import type { InputSource, ReviewResult } from "@/lib/types";
import { confirmationDigest, confirmationRecord } from "@/lib/confirmation";
import { EstimatePanel, PageSelector, type EstimateState } from "./ApproveStep";
import { SamplePicker, type SampleInfo } from "./input/SamplePicker";
import { PasteInput } from "./input/PasteInput";
import { PdfInput } from "./input/PdfInput";
import { PhotoInput } from "./input/PhotoInput";
import { PhotoProof } from "./input/PhotoProof";
import { TextCheck } from "./input/TextCheck";
import { ConsentStep, type PilotConsent } from "./ConsentStep";
import { Results } from "./results/Results";
import type { DraftPage } from "./input/draft";

type Step = "input" | "check" | "consent" | "analyzing" | "results";
type Tab = "sample" | "paste" | "pdf" | "photo";

export interface Draft {
  source: InputSource;
  sampleId?: string;
  /**
   * Public photo-proofing practice: the built-in sample's photos are proofed in the browser, but
   * only the sample ID is sent, so no custom text ever leaves the page in the public demo.
   */
  practice?: boolean;
  title: string;
  pages: DraftPage[];
}

export function ReviewApp({ config, samples }: { config: PublicConfig; samples: SampleInfo[] }) {
  const [step, setStep] = useState<Step>("input");
  const [tab, setTab] = useState<Tab>("sample");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmedDigest, setConfirmedDigest] = useState<string | null>(null);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [announce, setAnnounce] = useState("");
  /** Original page numbers chosen for review (1-based positions in the draft). */
  const [selected, setSelected] = useState<number[]>([]);
  const [estimate, setEstimate] = useState<EstimateState>({ status: "idle" });
  const [estimateNonce, setEstimateNonce] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pilotConsent = useRef<PilotConsent | null>(null);
  /** Guards against a second submit while one is in flight (the server also refuses duplicates). */
  const inFlight = useRef(false);

  const say = useCallback((m: string) => setAnnounce(m), []);
  const onPilotConsent = useCallback((c: PilotConsent | null) => {
    pilotConsent.current = c;
  }, []);

  // Move focus to the step heading on step change (keyboard + screen reader orientation).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  // Hero actions ("Review your lease", "Try a sample") open the workspace at a tab and move focus to it.
  useEffect(() => {
    const onStart = (e: Event) => {
      const t = (e as CustomEvent<Tab>).detail;
      setTab(t);
      setStep((s) => (s === "results" || s === "consent" || s === "check" ? s : "input"));
      requestAnimationFrame(() => {
        const el = document.getElementById("start");
        el?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        document.getElementById(`tab-${t}`)?.focus({ preventScroll: true });
      });
    };
    window.addEventListener("lc:start", onStart);
    return () => window.removeEventListener("lc:start", onStart);
  }, []);

  // Session-only state: remember every image object URL created for this session and revoke them
  // all on "Start over" or when the component unmounts (not on every edit, which would break images).
  const blobUrls = useRef(new Set<string>());
  useEffect(() => {
    for (const p of draft?.pages ?? []) for (const u of [p.imageUrl, p.viewUrl]) if (u) blobUrls.current.add(u);
  }, [draft]);
  useEffect(() => {
    const urls = blobUrls.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const reset = useCallback(() => {
    blobUrls.current.forEach((u) => URL.revokeObjectURL(u));
    blobUrls.current.clear();
    pilotConsent.current = null;
    setDraft(null);
    setResult(null);
    setError(null);
    setConfirmedDigest(null);
    setSelected([]);
    setEstimate({ status: "idle" });
    setStep("input");
    say("Cleared. The lease text, photos and results were removed from this page.");
  }, [say]);

  /** Any change to photos, order, rotation or transcript invalidates confirmation. */
  const updateDraftPages = useCallback(
    (pages: DraftPage[]) => {
      setDraft((d) => (d ? { ...d, pages } : d));
      setConfirmedDigest((prev) => {
        if (prev) say("Changes made. Please review and confirm the transcript again.");
        return null;
      });
    },
    [say],
  );

  const startDraft = useCallback(
    (d: Draft) => {
      setDraft(d);
      setResult(null);
      setError(null);
      setConfirmedDigest(null);
      setSelected(d.practice || d.source === "sample" ? d.pages.map((_, i) => i + 1) : eligiblePages(d.pages));
      if (d.source === "sample") {
        setStep("consent");
        say(`Sample "${d.title}" selected.`);
      } else {
        setStep("check");
        say(d.source === "photo" ? "Photos added. Review each page against its transcript." : "Text ready. Check it before review.");
      }
    },
    [say],
  );

  /** Move from checking the text to choosing pages: start with every readable page selected. */
  const toApprove = useCallback(() => {
    if (draft) setSelected(draft.practice ? draft.pages.map((_, i) => i + 1) : eligiblePages(draft.pages));
    setStep("consent");
  }, [draft]);

  /**
   * The one request builder for both the estimate and the review, so the approval covers exactly
   * what is sent: sample ID + page numbers, or the selected pages' text with original numbers.
   */
  const buildSelection = useCallback(async () => {
    if (!draft || !selected.length) return null;
    if (draft.source === "sample" || draft.practice) return { kind: "sample", sampleId: draft.sampleId, pageNumbers: selected };
    const pages = selected.map((n) => {
      const p = draft.pages[n - 1];
      return { id: p.id, rotation: p.rotation, text: p.text, number: n };
    });
    const base = { kind: "text", source: draft.source, totalPages: draft.pages.length, pages };
    if (draft.source !== "photo") return base;
    const rec = await confirmationRecord(draft.pages);
    return { ...base, confirmation: { confirmed: confirmedDigest === rec.digest, digest: rec.digest, pageDigests: rec.pageDigests } };
  }, [draft, selected, confirmedDigest]);

  // Estimate the selected pages whenever the selection changes on the approval step. This builds
  // the request on the server without calling the model or reserving a review.
  useEffect(() => {
    if (step !== "consent" || !draft) return;
    let cancelled = false;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      const sel = await buildSelection();
      if (!sel || cancelled) return;
      const key = JSON.stringify(sel);
      setEstimate({ status: "loading", key });
      try {
        const res = await fetch("/api/estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body: key, signal: ctl.signal });
        const json = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !json?.estimate) setEstimate({ status: "error", key, message: json?.error?.message ?? "Couldn't estimate the cost. Nothing was sent for analysis." });
        else setEstimate({ status: "ready", key, estimate: json.estimate, suggestions: json.suggestions ?? [] });
      } catch {
        if (!cancelled) setEstimate({ status: "error", key, message: "Couldn't reach the server to estimate the cost. Nothing was sent for analysis." });
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      ctl.abort();
    };
  }, [step, draft, buildSelection, estimateNonce]);

  const analyze = useCallback(
    async (opts: { fixtureBackup?: boolean } = {}) => {
      if (!draft || inFlight.current) return;
      setError(null);
      // Client-side gate (the server enforces the same rule independently).
      if (draft.source === "photo") {
        const digest = await confirmationDigest(draft.pages);
        if (!confirmedDigest || confirmedDigest !== digest) {
          setError({ code: "confirmation_required", message: "Confirm that you compared the transcript with the photos before analysis." });
          setStep("check");
          return;
        }
      }
      const sel = await buildSelection();
      if (!sel) return;
      const key = JSON.stringify(sel);
      const est = estimate.status === "ready" && estimate.key === key ? estimate.estimate : null;
      const paid = !opts.fixtureBackup && est?.sendsToAnthropic;
      if (!opts.fixtureBackup && (!est || !est.fits)) {
        setError({ code: "approval_stale", message: "The estimate isn't ready for the current pages yet." });
        return;
      }
      inFlight.current = true;
      setStep("analyzing");
      say(opts.fixtureBackup ? "Running the offline fixture backup." : "Reviewing the lease. This can take a few seconds.");
      const consent = config.deployment === "pilot" ? pilotConsent.current : true;
      // A fresh key per approval: a double click or a resent request can't start a second paid call.
      const approval = paid ? { digest: est!.approval.digest, maxBudgetUsd: est!.maxBudgetUsd, idempotencyKey: newApprovalKey() } : undefined;
      const body = sel.kind === "sample" ? { ...sel, fixtureBackup: opts.fixtureBackup, approval } : { ...sel, consent, fixtureBackup: opts.fixtureBackup, approval };
      try {
        const res = await fetch("/api/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.result) {
          const err = json?.error ?? { code: "provider_error", message: "The review service didn't respond correctly." };
          setError(err);
          if (err.code === "approval_stale" || err.code === "over_limit") setEstimateNonce((n) => n + 1);
          setStep(err.code === "confirmation_required" ? "check" : "consent");
          say(err.code === "approval_stale" ? "The estimate changed. Review the new estimate and approve again." : "The review could not be completed.");
          return;
        }
        const r = json.result as ReviewResult;
        setResult(r);
        setStep("results");
        const conflicts = r.findings.filter((f) => f.label === "potential_conflict").length;
        say(
          r.status === "complete"
            ? `Review complete. ${conflicts} potential conflict${conflicts === 1 ? "" : "s"} surfaced.`
            : r.status === "out_of_scope"
              ? "This document is outside what Lease Check covers."
              : "The analysis failed. See the explanation and options.",
        );
      } catch {
        setError({ code: "provider_unavailable", message: "Couldn't reach the review service. Check your connection and try again." });
        setStep("consent");
      } finally {
        inFlight.current = false;
      }
    },
    [draft, confirmedDigest, config.deployment, say, buildSelection, estimate],
  );

  const est = estimate.status === "ready" ? estimate.estimate : null;
  const paid = !!est?.sendsToAnthropic;
  const [selKey, setSelKey] = useState("");
  useEffect(() => {
    let live = true;
    buildSelection().then((s) => live && setSelKey(s ? JSON.stringify(s) : ""));
    return () => {
      live = false;
    };
  }, [buildSelection]);
  const estimateReady = estimate.status === "ready" && estimate.key === selKey && estimate.estimate.fits;
  const changePages = () => {
    const el = document.getElementById("page-select");
    el?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el?.querySelector<HTMLElement>("input:checked, input")?.focus({ preventScroll: true });
  };

  const stepIndex = { input: 0, check: 1, consent: 2, analyzing: 2, results: 3 }[step];
  const stepNames = ["Add a lease", draft?.source === "photo" ? "Proof photos" : "Check the text", "Choose pages & approve", "Results"];
  const custom = config.customInput;

  return (
    <div className="review-app" data-step={step}>
      <div aria-live="polite" role="status" className="sr-only">
        {announce}
      </div>
      <ModeStrip config={config} />

      {step !== "input" && (
        <ol className="steps" aria-label="Progress">
          {stepNames.map((n, i) => (
            <li key={n} data-state={i < stepIndex ? "done" : i === stepIndex ? "current" : "todo"} aria-current={i === stepIndex ? "step" : undefined}>
              {n}
            </li>
          ))}
        </ol>
      )}

      {step === "input" && (
        <section className="start card fade-in" id="start" aria-labelledby="step-h">
          <div className="start-head">
            <h2 id="step-h" ref={headingRef} tabIndex={-1}>
              Start a review
            </h2>
            <p className="small muted">
              {custom ? "Use a synthetic example, or add your own lease. Text and photos are read in this browser." : "Pick a synthetic example lease. Each one is written for this project and contains no real people."}
            </p>
          </div>
          <div role="tablist" className="tabs" aria-label="Input method">
            {(
              [
                ["sample", "Example leases"],
                ["paste", "Paste text"],
                ["pdf", "PDF"],
                ["photo", "Photos"],
              ] as [Tab, string][]
            ).map(([t, label]) => (
              <button
                key={t}
                role="tab"
                id={`tab-${t}`}
                aria-controls={`panel-${t}`}
                aria-selected={tab === t}
                tabIndex={tab === t ? 0 : -1}
                className="tab"
                onClick={() => setTab(t)}
                onKeyDown={(e) => {
                  const order: Tab[] = ["sample", "paste", "pdf", "photo"];
                  const i = order.indexOf(tab);
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    const next = order[(i + (e.key === "ArrowRight" ? 1 : 3)) % 4];
                    setTab(next);
                    document.getElementById(`tab-${next}`)?.focus();
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tabpanel">
            {tab === "sample" && <SamplePicker samples={samples} customInput={custom} onPick={startDraft} />}
            {tab !== "sample" && !custom && (
              <div className="notice-scope">
                <p>
                  <strong>Not available in the public demo.</strong> To protect privacy and control costs, this hosted version only analyzes the built-in
                  synthetic examples. You can still practise photo proofing with example L05&apos;s photos on the Example leases tab. To review your own lease,
                  run Lease Check on your own computer (see the README).
                </p>
              </div>
            )}
            {tab === "paste" && custom && <PasteInput onReady={startDraft} />}
            {tab === "pdf" && custom && <PdfInput onReady={startDraft} onPhotos={() => setTab("photo")} onPaste={() => setTab("paste")} />}
            {tab === "photo" && custom && <PhotoInput onReady={startDraft} />}
          </div>
        </section>
      )}

      {step === "check" && draft && (
        <section className="fade-in" aria-labelledby="step-h">
          <h2 id="step-h" ref={headingRef} tabIndex={-1}>
            {draft.source === "photo" ? "Proof each photo against its transcript" : "Check the text before review"}
          </h2>
          {draft.practice && (
            <p className="notice-scope small" data-testid="practice-note">
              <strong>Practice mode.</strong> You&apos;re proofing example L05&apos;s photos in this browser. Your edits stay here: the public demo analyzes the
              built-in L05 transcript, not the text you edit.
            </p>
          )}
          {error?.code === "confirmation_required" && (
            <div className="banner banner-danger" role="alert">
              <strong>Confirmation needed.</strong> {error.message}
            </div>
          )}
          {draft.source === "photo" ? (
            <PhotoProof
              pages={draft.pages}
              onChange={updateDraftPages}
              confirmed={!!confirmedDigest}
              onConfirm={async (yes) => {
                setConfirmedDigest(yes ? await confirmationDigest(draft.pages) : null);
                say(yes ? "Transcript confirmed. You can continue to review." : "Confirmation removed.");
              }}
              onContinue={toApprove}
              onBack={() => setStep("input")}
              say={say}
            />
          ) : (
            <TextCheck pages={draft.pages} onChange={updateDraftPages} onContinue={toApprove} onBack={() => setStep("input")} />
          )}
        </section>
      )}

      {(step === "consent" || step === "analyzing") && draft && (
        <section className="fade-in" aria-labelledby="step-h">
          <h2 id="step-h" ref={headingRef} tabIndex={-1}>
            Choose pages and approve
          </h2>
          <ConsentStep
            config={config}
            draft={draft}
            photoConfirmed={!!confirmedDigest}
            busy={step === "analyzing"}
            error={error}
            onPilotConsent={onPilotConsent}
            onAnalyze={() => analyze()}
            onBack={() => setStep(draft.source === "sample" ? "input" : "check")}
            onReset={reset}
            selected={selected}
            paid={paid}
            estimateReady={estimateReady}
            onChangePages={changePages}
            selector={
              <>
                <PageSelector
                  pages={draft.pages.map((p, i) => ({ number: i + 1, text: draft.practice ? p.text || "(photo page)" : p.text }))}
                  selected={selected}
                  onChange={setSelected}
                  disabled={step === "analyzing"}
                />
                <EstimatePanel state={estimate} onPick={setSelected} />
              </>
            }
          />
        </section>
      )}

      {step === "results" && result && draft && (
        <section className="fade-in" aria-labelledby="step-h">
          {draft.practice && (
            <p className="notice-scope small" data-testid="practice-result-note">
              These results come from the built-in L05 transcript. Your proofing edits were not sent. In local mode, the corrected transcript itself is analyzed.
            </p>
          )}
          <Results
            headingRef={headingRef}
            result={result}
            title={draft.title}
            onReset={reset}
            onEdit={() => setStep(draft.source === "sample" ? "input" : "check")}
            onRetry={() => (paid ? setStep("consent") : analyze())}
            onFixtureBackup={() => analyze({ fixtureBackup: true })}
          />
        </section>
      )}
    </div>
  );
}

/** Pages with text, as 1-based positions. Empty pages are listed in the selector but not selected. */
function eligiblePages(pages: DraftPage[]) {
  const nums = pages.flatMap((p, i) => (p.text.trim() ? [i + 1] : []));
  return nums.length ? nums : pages.map((_, i) => i + 1);
}

function newApprovalKey() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** One quiet line saying where the user is and how analysis works here. */
function ModeStrip({ config }: { config: PublicConfig }) {
  const where =
    config.deployment === "public"
      ? config.accessRequired
        ? "Invite-only course site · synthetic samples only"
        : "Course site · synthetic samples only"
      : config.deployment === "pilot"
        ? "Private pilot · signed-in testers"
        : "Running on this computer";
  return (
    <div className="mode-strip small" role="note" data-testid="mode-strip">
      <span className="mode-where" data-testid={config.publicDemo ? "public-banner" : undefined}>{where}</span>
      <span aria-hidden className="mode-sep">·</span>
      {config.fixtureMode ? (
        <span data-testid="fixture-banner">
          <strong>Fixture mode:</strong> fixed wording patterns instead of an AI model. No text leaves this server.
        </span>
      ) : config.providerConfigured ? (
        <span data-testid="live-banner">
          <strong>AI-assisted:</strong> {config.model} extracts facts from the lease; the app validates every result against the cited legal sources.
        </span>
      ) : (
        <span data-testid="live-banner">
          <strong>AI-assisted mode is selected but not available on this server</strong> ({config.model}). Reviews will fail visibly; you can then choose the
          offline fixture backup.
        </span>
      )}
    </div>
  );
}
