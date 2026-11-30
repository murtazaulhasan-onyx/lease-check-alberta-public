import type { ScopeAssessment } from "./types";

const OUT: [RegExp, string][] = [
  [/\b(commercial lease|commercial premises|retail premises|office premises|permitted use[^.]{0,40}business|net lease|tenant's business)\b/i, "The document appears to be a commercial lease. This tool covers residential tenancies only."],
  [/\b(mobile home site|Mobile Home Sites Tenancies Act|manufactured home (?:site|lot)|pad rent)\b/i, "The document appears to cover a mobile home site, which is excluded from the Residential Tenancies Act (s. 2(2)(a)) and out of scope."],
  [/\b(Residential Tenancies Act, 2006|Ontario|British Columbia|Residential Tenancy Act \[SBC|Saskatchewan|Manitoba|Quebec|Québec|Nova Scotia|New Brunswick)\b/i, "The document refers to another province's law or location. This tool covers Alberta only."],
];

const UNCERTAIN: [RegExp, string][] = [
  [/\b(landlord (?:also )?(?:lives|resides) (?:in|at) the (?:home|house|premises)|shared (?:kitchen|bathroom) with the (?:landlord|owner)|room in the owner's home)\b/i, "The lease suggests the landlord lives in the same home. Renting a room in the landlord's own living quarters may be excluded from the Act (s. 2(2)(c))."],
  [/\b(hotel|motel|bed and breakfast|campground|lodge)\b/i, "The lease mentions hotel/motel-type accommodation, which can be excluded for stays under 6 months (s. 2(2)(d))."],
  [/\b(student residence|residence hall|dormitor)/i, "Student residences without exclusive possession of a self-contained unit may be excluded (s. 2(2)(e))."],
  [/\b(continuing care|supportive living|lodge accommodation)\b/i, "Care and supportive-living accommodation may be excluded (s. 2(2)(f)–(h.1))."],
  [/\b(subsidi[sz]ed (?:public )?housing|social housing|rent[- ]geared[- ]to[- ]income|housing management body|Alberta Social Housing Corporation)\b/i, "The lease appears to be for subsidized public housing, where the Subsidized Public Housing Regulation (AR 191/2004) changes several rules."],
  [/\bBanff Housing Corporation\b/i, "The landlord appears to be the Banff Housing Corporation, which has its own sublet and assignment rules (AR 189/2004 s. 2)."],
  [/\bapproved hospital\b/i, "Approved hospitals are exempt from the Act (AR 189/2004 s. 1)."],
];

/**
 * Deterministic scope screen. Out-of-scope stops the review. Uncertain applicability keeps the
 * review running but downgrades every conclusion to "No clear match".
 */
export function assessScope(fullText: string): ScopeAssessment {
  const outReasons = OUT.filter(([re]) => re.test(fullText)).map(([, why]) => why);
  const mentionsAlberta = /\b(Alberta|Calgary|Edmonton|Lethbridge|Red Deer|Medicine Hat|Grande Prairie|Airdrie|St\.? Albert|Banff|Canmore)\b/i.test(fullText);
  const otherProvince = outReasons.some((r) => r.includes("another province"));
  if (outReasons.length && !(otherProvince && mentionsAlberta && outReasons.length === 1)) return { status: "out_of_scope", reasons: outReasons };

  const uncertain = UNCERTAIN.filter(([re]) => re.test(fullText)).map(([, why]) => why);
  if (otherProvince) uncertain.push("The lease mentions both Alberta and another province, so it's unclear which law applies.");
  if (!mentionsAlberta) uncertain.push("We couldn't find a reference to Alberta in the lease, so we can't confirm the Alberta Residential Tenancies Act applies.");
  if (!/\b(rent|tenant|tenancy|lease|residential)\b/i.test(fullText)) return { status: "out_of_scope", reasons: ["This doesn't look like a lease."] };
  return uncertain.length ? { status: "uncertain", reasons: uncertain } : { status: "in_scope", reasons: ["The lease refers to Alberta and residential premises."] };
}
