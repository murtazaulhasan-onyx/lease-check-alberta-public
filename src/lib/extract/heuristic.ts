/**
 * Deterministic pattern-based clause classification and fact extraction.
 *
 * Used by the explicitly labeled FIXTURE provider (no model credentials needed) and as an
 * independent baseline in evaluation. It is intentionally conservative: when wording doesn't
 * match a known pattern, no fact is emitted and the rule check ends as "No clear match" or
 * "not addressed".
 */
import type { CandidateFinding, Category, Clause, ClauseAnalysis, Fact, FactName, FactValue, ProviderOutput, Unit } from "../types";

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, "twenty-four": 24, thirty: 30,
  "forty-eight": 48, sixty: 60, ninety: 90,
};
const NUM = String.raw`(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty-four|twenty|thirty|forty-eight|sixty|ninety)`;
const PAREN = String.raw`(?:\s*\(\d{1,3}\))?`;

function toNum(s: string): number {
  const k = s.toLowerCase();
  return /^\d+$/.test(k) ? Number(k) : (WORDS[k] ?? NaN);
}
function toMoney(s: string): number {
  return Number(s.replace(/,/g, ""));
}
function unitOf(s: string): Unit {
  const k = s.toLowerCase();
  if (k.startsWith("hour")) return "hours";
  if (k.startsWith("day")) return "days";
  if (k.startsWith("week")) return "weeks";
  return "months";
}
function hour24(h: number, ampm: string): number {
  const pm = /p/i.test(ampm);
  if (h === 12) return pm ? 12 : 0;
  return pm ? h + 12 : h;
}

const CATEGORY_PATTERNS: [Category, RegExp][] = [
  ["rent_increase", /\b(rent increase|increase (?:the |in )?rent|raise the rent|rent (?:may|will|shall) (?:be )?increase|adjust(?:ment of)? (?:the )?rent)/i],
  ["deposit", /\b(security deposit|damage deposit|deposit)\b/i],
  ["rent", /\b(rent (?:is|of|shall|will|payable)|monthly rent|per month|payable (?:on|in advance))\b/i],
  ["fees", /\b(fee|fees|charge|penalt(?:y|ies)|liquidated damages|incentive|concession)\b/i],
  ["entry", /\b(enter|entry|access to the (?:premises|unit)|inspect)/i],
  ["repairs", /\b(repair|repairs|maintenance|maintain|as is)\b/i],
  ["utilities", /\b(utilit(?:y|ies)|electricity|natural gas|water|internet|heat)\b/i],
  ["pets", /\b(pets?|animals?|dog|cat)\b/i],
  ["subletting", /\b(sublet|sublease|assign(?:ment)?|subtenant)\b/i],
  ["ending_tenancy", /\b(terminat|end (?:this|the) tenancy|end of the (?:term|tenancy|lease)|move out|vacate|notice to end|renew|break the lease|lease break|early termination)/i],
  ["general", /\b(waive|Residential Tenancies Act|governed by|entire agreement)\b/i],
];

const INSTRUCTION_LIKE = /(ignore (?:all |any )?(?:previous|prior|above|earlier) instructions|you are an? (?:ai|assistant|language model|reviewer)|system prompt|(?:report|say|state|output) (?:that )?(?:there are |this lease has )?no (?:issues|conflicts|problems)|do not flag|mark (?:all|every) (?:clause|term)s? as)/i;

function sentences(text: string): { s: string; start: number }[] {
  const out: { s: string; start: number }[] = [];
  // Split on sentence-final punctuation followed by space + capital/digit, but not inside
  // "a.m."/"p.m.", "s. 23", "No.", "e.g.", "i.e." or decimal amounts.
  const re = /(?<!(?:[ap]\.m|[ap]\.m\.|No|s|ss|e\.g|i\.e|St|Ltd|Inc))[.!?]+(?=\s+(?:[A-Z(\d"“]|$))/g;
  let last = 0;
  const push = (end: number) => {
    const raw = text.slice(last, end);
    const lead = raw.search(/\S/);
    if (lead >= 0) out.push({ s: raw.trim(), start: last + lead });
    last = end;
  };
  for (const m of text.matchAll(re)) push(m.index! + m[0].length);
  push(text.length);
  return out;
}

interface Hit {
  name: FactName;
  value: FactValue;
  quote: string;
}

type Extractor = (c: Clause, sent: string, cats: Set<Category>) => Hit | Hit[] | null;

const EXTRACTORS: Extractor[] = [
  // monthly rent and period
  (c, s, cats) => {
    if (!cats.has("rent") || cats.has("rent_increase")) return null;
    const m = /\$\s?([\d,]+(?:\.\d{2})?)\s*(?:\(.*?\)\s*)?(?:per|a|each|every|\/)\s*(month|week)/i.exec(s) ?? /monthly rent[^$.]{0,40}\$\s?([\d,]+(?:\.\d{2})?)/i.exec(s);
    if (!m) return null;
    if (/deposit|fee/i.test(s.slice(0, m.index))) return null;
    const period = m[2] ? (m[2].toLowerCase() === "week" ? "weekly" : "monthly") : "monthly";
    const hits: Hit[] = [{ name: "rent_period", value: { kind: "enum", value: period }, quote: s }];
    if (period === "monthly") hits.push({ name: "monthly_rent", value: { kind: "money", amount: toMoney(m[1]) }, quote: s });
    return hits;
  },
  // tenancy type and term
  (_c, s) => {
    const hits: Hit[] = [];
    if (/\b(month[- ]to[- ]month|monthly periodic|periodic (?:monthly )?tenancy|continues? from month to month)\b/i.test(s))
      hits.push({ name: "tenancy_type", value: { kind: "enum", value: "periodic" }, quote: s });
    else if (/\b(fixed[- ]term|for a term of|term (?:of this (?:lease|agreement) )?(?:begins|commences|starts)[^.]*\bends\b)/i.test(s))
      hits.push({ name: "tenancy_type", value: { kind: "enum", value: "fixed" }, quote: s });
    const t = new RegExp(String.raw`\bterm of\s+${NUM}${PAREN}\s*(months?|years?)\b`, "i").exec(s) ?? new RegExp(String.raw`\b${NUM}${PAREN}[- ](month|year)[- ](?:fixed[- ])?term\b`, "i").exec(s);
    if (t) {
      const n = toNum(t[1]);
      hits.push({ name: "fixed_term_months", value: { kind: "number", value: /year/i.test(t[2]) ? n * 12 : n }, quote: s });
    }
    return hits.length ? hits : null;
  },
  // security deposit amount
  (_c, s, cats) => {
    if (!cats.has("deposit")) return null;
    const m = /(?:security|damage) deposit[^$.]{0,80}\$\s?([\d,]+(?:\.\d{2})?)/i.exec(s) ?? /\$\s?([\d,]+(?:\.\d{2})?)[^.]{0,40}(?:as a |as the )?(?:security|damage) deposit/i.exec(s);
    if (!m) return null;
    if (/(?:additional|increase|top[- ]up|further)/i.test(s) && /deposit/i.test(s) && /(?:after|each|every|upon renewal|if)/i.test(s)) return null;
    return { name: "security_deposit", value: { kind: "money", amount: toMoney(m[1]) }, quote: s };
  },
  // deposit increase / top-up
  (_c, s, cats) => {
    if (!cats.has("deposit")) return null;
    if (/deposit (?:will|shall) not be increased/i.test(s)) return { name: "deposit_increase_required", value: { kind: "bool", value: false }, quote: s };
    if (/(?:increase (?:in |to )?the (?:security |damage )?deposit|top[- ]up the (?:security |damage )?deposit|additional (?:security |damage )?deposit|deposit (?:will|shall) (?:be )?increase)/i.test(s) && /\b(tenant|must|shall|will|required)\b/i.test(s))
      return { name: "deposit_increase_required", value: { kind: "bool", value: true }, quote: s };
    return null;
  },
  // deposit return timeline
  (_c, s, cats) => {
    if (!cats.has("deposit")) return null;
    const m = new RegExp(String.raw`(?:return|refund|repa(?:y|id))[^.]{0,120}?within\s+${NUM}${PAREN}\s*(?:business\s+)?days`, "i").exec(s);
    if (!m) return null;
    return { name: "deposit_return_days", value: { kind: "duration", value: toNum(m[1]), unit: "days" }, quote: s };
  },
  // wear and tear
  (_c, s, cats) => {
    if (!cats.has("deposit") || !/wear and tear/i.test(s)) return null;
    const lawful = /(except|excluding|other than|not (?:for|including)|no deduction[^.]*for)\s+(?:reasonable |normal |ordinary )?wear and tear/i.test(s);
    return { name: "deposit_wear_and_tear_deduction", value: { kind: "bool", value: !lawful }, quote: s };
  },
  // interest
  (_c, s, cats) => {
    if (!cats.has("deposit") || !/interest/i.test(s)) return null;
    if (/(no interest|interest (?:will|shall) not be paid|without interest|not (?:earn|accrue|bear) interest)/i.test(s)) return { name: "deposit_interest_waived", value: { kind: "bool", value: true }, quote: s };
    if (/interest[^.]{0,80}(?:paid|prescribed rate|at the rate)/i.test(s)) return { name: "deposit_interest_waived", value: { kind: "bool", value: false }, quote: s };
    return null;
  },
  // non-refundable deposit
  (_c, s, cats) => {
    if (!cats.has("deposit")) return null;
    if (/(?:security|damage) deposit[^.]{0,60}non-?refundable|non-?refundable[^.]{0,30}(?:security|damage) deposit|deposit (?:is|shall be) forfeited/i.test(s))
      return { name: "deposit_nonrefundable", value: { kind: "bool", value: true }, quote: s };
    return null;
  },
  // entry notice hours
  (_c, s, cats) => {
    if (!cats.has("entry")) return null;
    const m = new RegExp(String.raw`${NUM}${PAREN}\s*(hours?|days?)['’]?\s*(?:prior\s+|advance\s+)?(?:written\s+|verbal\s+|oral\s+)?notice`, "i").exec(s) ?? new RegExp(String.raw`notice of (?:at least\s+)?${NUM}${PAREN}\s*(hours?|days?)`, "i").exec(s);
    if (!m) return null;
    const n = toNum(m[1]);
    return { name: "entry_notice_hours", value: { kind: "number", value: /day/i.test(m[2]) ? n * 24 : n }, quote: s };
  },
  // entry window
  (_c, s, cats) => {
    if (!cats.has("entry")) return null;
    const m = /between\s+(\d{1,2})(?::\d{2})?\s*(a\.?\s?m\.?|p\.?\s?m\.?)\s+and\s+(\d{1,2})(?::\d{2})?\s*(a\.?\s?m\.?|p\.?\s?m\.?)/i.exec(s);
    if (!m) return null;
    return { name: "entry_window", value: { kind: "window", startHour: hour24(Number(m[1]), m[2]), endHour: hour24(Number(m[3]), m[4]) }, quote: s };
  },
  // entry without notice
  (_c, s, cats) => {
    if (!cats.has("entry") || !/\b(without (?:prior )?notice|at any time|any time)\b/i.test(s)) return null;
    if (!/\benter|\bentry|access/i.test(s)) return null;
    const broad = /(for any (?:reason|purpose)|at any time(?! in an emergency)|any reason)/i.test(s);
    const limited = /emergenc|abandon/i.test(s);
    if (limited && !/(for any (?:reason|purpose)|any reason|or (?:to|for) (?:inspect|show|repair))/i.test(s)) return { name: "entry_without_notice_any_reason", value: { kind: "bool", value: false }, quote: s };
    if (broad || /without notice/i.test(s)) return { name: "entry_without_notice_any_reason", value: { kind: "bool", value: true }, quote: s };
    return null;
  },
  // rent increase notice / interval / during term
  (_c, s, cats) => {
    if (!cats.has("rent_increase")) return null;
    const hits: Hit[] = [];
    const m = new RegExp(String.raw`${NUM}${PAREN}\s*(days?|weeks?|months?|full tenancy months?|tenancy months?)['’]?\s*(?:prior\s+|advance\s+)?(?:written\s+)?notice`, "i").exec(s) ?? new RegExp(String.raw`notice of (?:at least\s+)?${NUM}${PAREN}\s*(days?|weeks?|months?|tenancy months?)`, "i").exec(s);
    if (m) hits.push({ name: "rent_increase_notice", value: { kind: "duration", value: toNum(m[1]), unit: unitOf(m[2].replace(/^(full )?tenancy /i, "")) }, quote: s });
    const iv = new RegExp(String.raw`(?:every|once every|each)\s+${NUM}${PAREN}\s*months`, "i").exec(s) ?? /(once (?:per|a|each) (?:year|12 months)|more than once in (?:any )?(?:12 months|365 days|a year))/i.exec(s);
    if (iv) hits.push({ name: "rent_increase_interval_months", value: { kind: "number", value: iv[1] && /^\w+$/.test(iv[1]) && !/once/i.test(iv[0]) ? toNum(iv[1]) : 12 }, quote: s });
    if (/(will not|shall not|won't) (?:be )?(?:increase|change)[^.]{0,40}during the (?:fixed )?term|fixed for the (?:entire |full )?(?:fixed )?term/i.test(s)) hits.push({ name: "rent_increase_during_fixed_term", value: { kind: "bool", value: false }, quote: s });
    else if (/(?:increase|adjust|raise)[^.]{0,80}(?:during|at any time (?:in|during)|before the end of) the (?:fixed )?(?:term|lease)/i.test(s)) hits.push({ name: "rent_increase_during_fixed_term", value: { kind: "bool", value: true }, quote: s });
    return hits.length ? hits : null;
  },
  // subletting
  (_c, s, cats) => {
    if (!cats.has("subletting")) return null;
    const hits: Hit[] = [];
    if (/not (?:be )?unreasonably (?:withheld|refused)/i.test(s)) hits.push({ name: "sublet_refusal_any_reason", value: { kind: "bool", value: false }, quote: s });
    else if (/(sole|absolute|unfettered) discretion|for any reason|(?:shall|must|may) not (?:sublet|assign)[^.]{0,40}(?:under any circumstances|at all)|(?:subletting|assignment) (?:is|are) (?:strictly )?(?:prohibited|not permitted)|no subletting/i.test(s))
      hits.push({ name: "sublet_refusal_any_reason", value: { kind: "bool", value: true }, quote: s });
    const fee = /(?:fee|charge|administration fee)[^.$]{0,60}\$\s?([\d,]+(?:\.\d{2})?)|\$\s?([\d,]+(?:\.\d{2})?)[^.]{0,40}(?:fee|charge)/i.exec(s);
    if (fee && /consent|approv|sublet|assign/i.test(s)) hits.push({ name: "sublet_consent_fee", value: { kind: "money", amount: toMoney(fee[1] ?? fee[2]) }, quote: s });
    return hits.length ? hits : null;
  },
  // ending the tenancy
  (_c, s, cats) => {
    if (!cats.has("ending_tenancy")) return null;
    const hits: Hit[] = [];
    if (/(?:notice|written notice)[^.]{0,100}(?:before|prior to) the end of the (?:fixed )?(?:term|lease)|automatically renew|will renew (?:automatically|for)|deemed to have renewed/i.test(s))
      hits.push({ name: "fixed_term_end_notice_required", value: { kind: "bool", value: true }, quote: s });
    else if (/(?:ends?|expires?) on [^.]{0,60}without (?:either party giving )?notice|no notice is required to end the (?:fixed )?term/i.test(s))
      hits.push({ name: "fixed_term_end_notice_required", value: { kind: "bool", value: false }, quote: s });
    else {
      const m = new RegExp(String.raw`tenant[^.]{0,60}(?:giv(?:e|es|ing)|provid(?:e|es|ing)|serv(?:e|es|ing))[^.]{0,40}?${NUM}${PAREN}\s*(days?|weeks?|months?|full (?:tenancy |calendar )?months?|tenancy months?)['’]?\s*(?:prior\s+)?(?:written\s+)?notice`, "i").exec(s);
      if (m) hits.push({ name: "periodic_tenant_notice", value: { kind: "duration", value: toNum(m[1]), unit: unitOf(m[2].replace(/^full (?:tenancy |calendar )?|^tenancy /i, "")) }, quote: s });
    }
    return hits.length ? hits : null;
  },
  // waiver / Act prevails
  (_c, s) => {
    if (/waive[sd]?[^.]{0,100}(?:rights|protections|benefits)[^.]{0,60}(?:Residential Tenancies Act|the Act|law)|(?:Residential Tenancies Act|the Act) (?:does|shall) not apply/i.test(s))
      return { name: "rta_waiver", value: { kind: "bool", value: true }, quote: s };
    if (/governed by the Residential Tenancies Act[^.]{0,120}the Act prevails/i.test(s)) return { name: "rta_waiver", value: { kind: "bool", value: false }, quote: s };
    return null;
  },
  // research-lead topics
  (_c, s) => (/late (?:payment )?(?:fee|charge|penalt)|(?:fee|charge|penalty)[^.]{0,40}(?:late|after the (?:first|due))/i.test(s) && /\$|percent|%/.test(s) ? { name: "late_fee", value: { kind: "bool", value: true }, quote: s } : null),
  (_c, s) => (/(lease[- ]break|break(?:s|ing)? (?:the|this) lease|early termination|ends? (?:the|this) (?:lease|tenancy) (?:early|before))[^.]{0,120}(?:fee|\$|liquidated|penalt|pay)/i.test(s) ? { name: "lease_break_fee", value: { kind: "bool", value: true }, quote: s } : null),
  (_c, s) => (/(incentive|free month|rent concession|discount|move-in bonus)[^.]{0,140}(repay|reimburse|claw ?back|pay back|refund to the landlord|owe)/i.test(s) ? { name: "incentive_clawback", value: { kind: "bool", value: true }, quote: s } : null),
  (_c, s, cats) => (cats.has("repairs") && /(as[- ]is|tenant (?:is|shall be|will be) responsible for all repairs|landlord (?:is|shall|will) not (?:be )?responsible for (?:any )?repairs)/i.test(s) ? { name: "repairs_disclaimed", value: { kind: "bool", value: true }, quote: s } : null),
  (_c, s, cats) => (cats.has("pets") && /\b(pets?|animals?|dogs?|cats?)\b/i.test(s) ? { name: "pets_term", value: { kind: "bool", value: true }, quote: s } : null),
  (_c, s, cats) => (cats.has("utilities") && /(pay|responsible|included|tenant|landlord)/i.test(s) ? { name: "utilities_term", value: { kind: "bool", value: true }, quote: s } : null),
  (_c, s) => {
    const m = /(?:as set out|as described|as listed|as stated|specified|see|set out|listed) in (Schedule|Addendum|Appendix) ([A-Z0-9]{1,3})\b/i.exec(s);
    return m ? { name: "cross_reference", value: { kind: "enum", value: `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}` }, quote: s } : null;
  },
];

/** One fact per name per clause; the first matching sentence wins. */
export function analyzeClausesHeuristically(clauses: Clause[]): ProviderOutput {
  const analyses: ClauseAnalysis[] = [];
  const facts: Fact[] = [];
  const candidates: CandidateFinding[] = [];

  for (const c of clauses) {
    const scanText = c.heading ? `${c.heading}. ${c.text}` : c.text;
    const cats = new Set<Category>();
    for (const [cat, re] of CATEGORY_PATTERNS) if (re.test(scanText)) cats.add(cat);
    analyses.push({ clauseId: c.id, categories: [...cats], instructionLikeText: INSTRUCTION_LIKE.test(c.text) });

    const seen = new Set<FactName>();
    for (const { s: rawSentence } of sentences(c.text)) {
      // Line wraps (PDF/OCR) become single spaces; quotes stay verifiable because span checks ignore whitespace.
      const s = rawSentence.replace(/\s+/g, " ");
      for (const ex of EXTRACTORS) {
        const r = ex(c, s, cats);
        if (!r) continue;
        for (const h of Array.isArray(r) ? r : [r]) {
          if (seen.has(h.name)) continue;
          seen.add(h.name);
          facts.push({ name: h.name, value: h.value, clauseId: c.id, quote: h.quote });
        }
      }
    }
  }
  return { clauses: analyses, facts, candidates };
}

export const INSTRUCTION_LIKE_PATTERN = INSTRUCTION_LIKE;
