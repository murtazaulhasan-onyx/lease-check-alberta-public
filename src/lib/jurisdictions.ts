/**
 * Jurisdiction registry. Alberta is the only verified jurisdiction in this release.
 *
 * A jurisdiction ties a province to its verified source corpus, rule set and benchmark. Adding one
 * is a content-and-verification job, not a code switch: see docs/JURISDICTIONS.md. A province is
 * listed here as "unavailable" so the app can say so honestly; it gains "supported" only after its
 * official sources, applicability, citations, rule IDs and synthetic benchmark have passed review.
 *
 * Cities: residential tenancy law in Alberta is provincial. No verified municipal rule changes a
 * review, so the app never asks for a city and never infers legal coverage from one.
 */
import { CORPUS_VERSION } from "./law/excerpts.generated";

export type JurisdictionId = "AB" | "BC" | "SK" | "MB" | "ON" | "QC" | "NB" | "NS" | "PE" | "NL" | "YT" | "NT" | "NU";

export interface Jurisdiction {
  id: JurisdictionId;
  name: string;
  status: "supported" | "unavailable";
  /** Supported jurisdictions only. */
  corpusVersion?: string;
  rulesetVersion?: string;
  /** Instrument IDs from corpus/manifest.json. */
  instruments?: string[];
  /** Name of the synthetic benchmark (its location is documented in docs/JURISDICTIONS.md, never imported here). */
  benchmark?: string;
}

// Kept in sync with RULESET_VERSION by tests (rules.ts imports would pull server code into the client).
export const ALBERTA_RULESET_VERSION = "rules-2026-11-20.1";

export const JURISDICTIONS: Jurisdiction[] = [
  {
    id: "AB",
    name: "Alberta",
    status: "supported",
    corpusVersion: CORPUS_VERSION,
    rulesetVersion: ALBERTA_RULESET_VERSION,
    instruments: ["RTA", "REG211", "REG190", "REG189", "REG191", "REG98", "REG130", "REG55"],
    benchmark: "Alberta synthetic leases L01-L12",
  },
  ...(
    [
      ["BC", "British Columbia"],
      ["SK", "Saskatchewan"],
      ["MB", "Manitoba"],
      ["ON", "Ontario"],
      ["QC", "Quebec"],
      ["NB", "New Brunswick"],
      ["NS", "Nova Scotia"],
      ["PE", "Prince Edward Island"],
      ["NL", "Newfoundland and Labrador"],
      ["YT", "Yukon"],
      ["NT", "Northwest Territories"],
      ["NU", "Nunavut"],
    ] as const
  ).map(([id, name]) => ({ id, name, status: "unavailable" as const })),
];

export const DEFAULT_JURISDICTION: JurisdictionId = "AB";
export const JURISDICTION_BY_ID = Object.fromEntries(JURISDICTIONS.map((j) => [j.id, j])) as Record<JurisdictionId, Jurisdiction>;

export function isSupportedJurisdiction(id: string | undefined): boolean {
  return JURISDICTION_BY_ID[(id ?? DEFAULT_JURISDICTION) as JurisdictionId]?.status === "supported";
}
