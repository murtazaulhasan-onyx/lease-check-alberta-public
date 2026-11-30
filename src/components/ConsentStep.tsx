"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { pageRanges } from "@/lib/approval";
import { assessScope } from "@/lib/scope";
import type { PublicConfig } from "@/lib/server/config";
import type { Draft } from "./ReviewApp";

export interface PilotConsent {
  version: string;
  syntheticAttested: boolean;
}

export function ConsentStep({
  config, draft, photoConfirmed, busy, error, onAnalyze, onBack, onReset, onPilotConsent, selected, selector, paid, estimateReady, onChangePages,
}: {
  config: PublicConfig;
  draft: Draft;
  photoConfirmed: boolean;
  busy: boolean;
  error: { code: string; message: string } | null;
  onAnalyze: () => void;
  onBack: () => void;
  onReset: () => void;
  onPilotConsent: (c: PilotConsent | null) => void;
  /** Original page numbers chosen for review. */
  selected: number[];
  /** Page selector and estimate panel. */
  selector: ReactNode;
  /** The estimate says this analysis is sent to a paid model (approval required). */
  paid: boolean;
  /** The estimate matches the current selection and fits the limit. */
  estimateReady: boolean;
  onChangePages: () => void;
}) {
  const chosen = useMemo(() => draft.pages.filter((_, i) => selected.includes(i + 1)), [draft.pages, selected]);
  const chars = chosen.reduce((n, p) => n + p.text.length, 0);
  const total = draft.pages.length;
  const pagesLine = selected.length === total ? `all ${total} page${total === 1 ? "" : "s"}` : `pages ${pageRanges(selected)} of ${total}`;
  const sendsSampleId = draft.source === "sample" || draft.practice;
  const blocked = draft.source === "photo" && !photoConfirmed;
  const pilot = config.deployment === "pilot" && !sendsSampleId ? config.pilot : null;
  const [accepted, setAccepted] = useState(false);
  const [synthetic, setSynthetic] = useState(false);
  const pilotReady = !pilot || (accepted && (!pilot.syntheticOnly || synthetic));
  // Location check before analysis (the server applies the same screen and decides).
  const scope = useMemo(() => (sendsSampleId ? null : assessScope(chosen.map((p) => p.text).join("\n\n"))), [sendsSampleId, chosen]);
  const locationIssue = scope && scope.status !== "in_scope" ? scope : null;
  const [locationAck, setLocationAck] = useState(false);
  const locationReady = !locationIssue || locationAck;
  useEffect(() => {
    onPilotConsent(pilot && pilotReady ? { version: pilot.consentVersion, syntheticAttested: synthetic } : null);
  }, [pilot, pilotReady, synthetic, onPilotConsent]);

  return (
    <div className="stack">
      {selector}
      <div className="card pad privacy">
        <h3>What happens when you select {paid ? "Approve analysis" : "Analyze"}</h3>
        <ul className="plain-list">
          <li data-testid="text-analyzed">
            <strong>Text analyzed:</strong>{" "}
            {draft.practice
              ? `the built-in ${draft.sampleId} transcript (the canonical sample text), ${pagesLine}. Your proofing edits are not analyzed.`
              : sendsSampleId
                ? `the sample's built-in text, ${pagesLine}.`
                : `${draft.source === "photo" ? "your confirmed transcript" : draft.source === "pdf" ? "the text read from your PDF, as you checked it" : "the text you pasted, as you checked it"}, ${pagesLine} (${chars.toLocaleString()} characters).`}
          </li>
          <li>
            <strong>Sent from this browser:</strong>{" "}
            {sendsSampleId
              ? `only the sample ID and the page numbers${draft.practice ? ". Your proofing edits and the photos stay in this browser tab" : ""}.`
              : `the text of the selected pages and their page numbers.`}{" "}
            {!sendsSampleId && draft.source === "photo" && "Photos are never sent; they stay in this browser tab."}
            {!sendsSampleId && draft.source === "pdf" && "The PDF file itself is never sent."}
          </li>
          <li>
            <strong>Analyzed by:</strong>{" "}
            {config.fixtureMode ? (
              <>this app&apos;s server only, using fixed wording patterns (fixture mode). Nothing is sent to an AI provider.</>
            ) : (
              <>
                this app&apos;s server, which sends the lease text (never photos or files) to Anthropic&apos;s API ({config.model}). The AI extracts facts and
                quotes from the lease; the app then checks every result against the cited legal sources and its own rules. Anthropic states that API inputs and
                outputs are deleted within 30 days, and that content flagged under its usage policy may be kept for up to 2 years (privacy center, checked
                2026-11-20).
              </>
            )}
          </li>
          <li>
            <strong>Kept by Lease Check:</strong> nothing. The lease text, photos and results exist only in this browser tab&apos;s memory. They aren&apos;t written
            to storage, logs or analytics, and they&apos;re gone when you select Start over or close the tab.
          </li>
          <li>
            <strong>Results:</strong> legal information from a limited set of checks, not legal advice and never a sign that the lease is safe to sign. You decide
            what to do, and you send any letter yourself.
          </li>
        </ul>
      </div>

      {pilot && (
        <fieldset className="card pad pilot-consent" data-testid="pilot-consent">
          <legend className="sr-only">Pilot notice</legend>
          <h3>Pilot notice</h3>
          <p className="small">
            This is a private test of Lease Check. Your text is used only to produce this review and is not stored by Lease Check. Notice version{" "}
            <span className="mono">{pilot.consentVersion}</span>.
          </p>
          <label className="check">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} data-testid="pilot-accept" />
            <span>I have read what is sent and kept, and I agree to this review.</span>
          </label>
          {pilot.syntheticOnly && (
            <label className="check">
              <input type="checkbox" checked={synthetic} onChange={(e) => setSynthetic(e.target.checked)} data-testid="pilot-synthetic" />
              <span>
                This document is a <strong>synthetic test lease</strong>. It contains no real person&apos;s name, address or other personal information.
              </span>
            </label>
          )}
        </fieldset>
      )}

      {locationIssue && (
        <div className="card pad location-check" role="group" aria-labelledby="loc-h" data-testid="location-check">
          <h3 id="loc-h">Check where this lease applies</h3>
          <p className="small">
            Lease Check applies <strong>Alberta</strong> residential tenancy law only. Other provinces aren&apos;t supported yet.
          </p>
          <ul className="small">
            {locationIssue.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <label className="check">
            <input type="checkbox" checked={locationAck} onChange={(e) => setLocationAck(e.target.checked)} data-testid="location-ack" />
            <span>
              I understand. If the lease isn&apos;t for an Alberta residential tenancy, the review will stop or show no conclusions.
            </span>
          </label>
        </div>
      )}

      {blocked && (
        <div className="banner banner-danger" role="alert">
          <strong>Transcript not confirmed.</strong> Go back and confirm the photo transcript first.
        </div>
      )}
      {error && error.code !== "confirmation_required" && (
        <div className="banner banner-danger" role="alert" data-testid="review-error">
          <strong>{errorTitle(error.code)}</strong> {error.message}
        </div>
      )}
      <div className="row spread">
        <div className="row">
          <button className="btn" onClick={onBack} disabled={busy}>Back</button>
          <button className="btn btn-ghost" onClick={onReset} disabled={busy}>Start over</button>
        </div>
        <div className="row">
          <button className="btn" onClick={onChangePages} disabled={busy} data-testid="change-pages">
            Change pages
          </button>
          <button
            className="btn btn-primary btn-lg"
            data-testid="analyze"
            onClick={onAnalyze}
            disabled={busy || blocked || !pilotReady || !locationReady || !estimateReady}
            aria-describedby={paid ? "est-h" : undefined}
          >
            {busy ? (
              <>
                <span className="spinner" aria-hidden /> Analyzing…
              </>
            ) : paid ? (
              "Approve analysis"
            ) : (
              "Analyze"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function errorTitle(code: string) {
  return (
    {
      public_mode_restricted: "Not available in the public demo.",
      access_required: "Sign-in required.",
      jurisdiction_unsupported: "Province not supported.",
      consent_required: "Consent needed.",
      approval_required: "Approval needed.",
      approval_stale: "The estimate changed.",
      duplicate_request: "Already started.",
      over_limit: "Over the per-review limit.",
      quota_exhausted: "No reviews left.",
      rate_limited: "Too many requests.",
      input_rejected: "The lease couldn't be accepted.",
      provider_unavailable: "Analysis unavailable.",
      provider_timeout: "Analysis timed out.",
    } as Record<string, string>
  )[code] ?? "Analysis failed.";
}
