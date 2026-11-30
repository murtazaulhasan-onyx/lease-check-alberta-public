/**
 * Cost-approval binding (isomorphic: browser, Node, Workers).
 *
 * An approval is a SHA-256 digest over everything that determines what a paid review would send
 * and cost: the exact selected pages (original page numbers, ids, rotation, text) or the sample ID
 * and selected sample pages, the provider and model, the pricing version, and the caps. The server
 * recomputes it before spending; any change makes the approval stale.
 */

export interface SelectedTextPage {
  number: number;
  id: string;
  rotation: number;
  text: string;
}

export type ApprovalSelection =
  | { kind: "sample"; sampleId: string; pageNumbers: number[] }
  | { kind: "text"; pages: SelectedTextPage[] };

export interface ApprovalConfig {
  provider: string;
  model: string;
  pricingVersion: string;
  mode: string;
  maxOutputTokens: number;
  maxInputTokens: number;
  attempts: number;
  capUsd: number;
}

export const APPROVAL_VERSION = "approval-v1";

export function canonicalApproval(sel: ApprovalSelection, cfg: ApprovalConfig): string {
  const selection =
    sel.kind === "sample"
      ? ["sample", sel.sampleId, sel.pageNumbers]
      : ["text", sel.pages.map((p) => [p.number, p.id, ((p.rotation % 360) + 360) % 360, p.text.replace(/\r\n?/g, "\n")])];
  return JSON.stringify([APPROVAL_VERSION, selection, cfg.provider, cfg.model, cfg.pricingVersion, cfg.mode, cfg.maxOutputTokens, cfg.maxInputTokens, cfg.attempts, Math.round(cfg.capUsd * 1e6)]);
}

export async function sha256Hex(s: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const approvalDigest = (sel: ApprovalSelection, cfg: ApprovalConfig) => sha256Hex(canonicalApproval(sel, cfg));

/** Human-readable page list: [1,2,3,5,7,8] -> "1–3, 5, 7–8". */
export function pageRanges(nums: number[]): string {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(i === j ? `${s[i]}` : `${s[i]}–${s[j]}`);
    i = j;
  }
  return out.join(", ");
}

/**
 * The partial-review sentence used everywhere a result is shown (summary, evidence, letter):
 * "Reviewed pages 1–10 of 30. Pages 11–30 were not reviewed." Null when every page was reviewed.
 */
export function partialDisclosure(pages: { reviewed: number[]; total: number } | undefined | null): string | null {
  if (!pages || !pages.reviewed.length) return null;
  const seen = new Set(pages.reviewed);
  const missing = Array.from({ length: pages.total }, (_, i) => i + 1).filter((n) => !seen.has(n));
  if (!missing.length) return null;
  const many = (ns: number[]) => (ns.length === 1 ? "Page" : "Pages");
  return `Reviewed ${many(pages.reviewed).toLowerCase()} ${pageRanges(pages.reviewed)} of ${pages.total}. ${many(missing)} ${pageRanges(missing)} ${missing.length === 1 ? "was" : "were"} not reviewed.`;
}

/** Parse "1-3, 5, 7–8" into sorted unique page numbers within [1, max]; null when invalid. */
export function parsePageRanges(input: string, max: number): number[] | null {
  const out = new Set<number>();
  for (const part of input.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || b > max) return null;
    for (let n = a; n <= b; n++) out.add(n);
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
}
