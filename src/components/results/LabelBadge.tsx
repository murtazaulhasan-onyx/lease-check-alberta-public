import { LABEL_TEXT, type Label } from "@/lib/types";

const CLS: Record<Label, string> = { potential_conflict: "label-conflict", no_issue_found: "label-noissue", research_lead: "label-research", no_clear_match: "label-unclear" };

export function LabelBadge({ label }: { label: Label }) {
  return (
    <span className={`label ${CLS[label]}`} data-label={label}>
      <LabelIcon label={label} />
      {LABEL_TEXT[label]}
    </span>
  );
}

export function LabelIcon({ label }: { label: Label }) {
  if (label === "potential_conflict")
    return (
      <svg viewBox="0 0 16 16" aria-hidden>
        <path d="M8 1.5 15 14H1z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M8 6v4M8 11.8v.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  if (label === "no_issue_found")
    return (
      <svg viewBox="0 0 16 16" aria-hidden>
        <rect x="1.8" y="1.8" width="12.4" height="12.4" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5 8.2h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  if (label === "research_lead")
    return (
      <svg viewBox="0 0 16 16" aria-hidden>
        <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M10.4 10.4 14.5 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 16 16" aria-hidden>
      <circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.4 1.6" />
      <path d="M6.3 6.3a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1v.3M8 11.6v.3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export const SCOPE_SENTENCE = "Only the listed rules were checked. This is not a determination that the lease is legal or safe to sign.";
