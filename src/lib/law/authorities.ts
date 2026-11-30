/**
 * Authority cards: the legal sources the rule catalog and results cite.
 *
 * Legal text is never typed by hand here. Each card lists provision IDs from the verified,
 * provision-level index (src/data/corpus.json, built by scripts/build-corpus.ts from the official
 * King's Printer consolidations), and the quoted text is derived from that index in code via the
 * generated module ./excerpts.generated.ts. A unit test checks the generated text equals the index.
 *
 * Reproduction: Alberta King's Printer permits reproduction of Alberta statutes and regulations
 * without permission or charge, provided due diligence is exercised to ensure accuracy and
 * copyright is acknowledged (https://kings-printer.alberta.ca/copyright.cfm, checked 2026-11-20).
 * "The official Statutes and Regulations should be consulted for all purposes of interpreting
 * and applying the law."
 *
 * Plain-language notes are our own summaries (legal information, not legal advice) and are
 * marked as such in the UI. Guidance entries (CPLEA) are summarized and linked, not reproduced,
 * because reproduction terms for that material were not confirmed.
 */
import { CORPUS_INSTRUMENTS, CORPUS_VERSION as INDEX_VERSION, PROVISION_TEXT } from "./excerpts.generated";

export const CORPUS_VERSION = INDEX_VERSION;

export type AuthorityKind = "legislation" | "regulation" | "guidance" | "decision";

export interface Instrument {
  id: string;
  title: string;
  citation: string;
  kind: AuthorityKind;
  url: string;
  currentAsOf?: string; // as stated on the official consolidation
  checked: string;
  attribution?: string;
  note?: string;
  /** core | scope | procedural | historical (legal instruments); guidance has none. */
  scopeRole?: string;
}

export interface Authority {
  id: string;
  instrumentId: string;
  section: string; // display, e.g. "s. 43"
  heading: string;
  /** Provision IDs in the verified index whose text is quoted on this card. */
  provisions: string[];
  /** Verbatim quotations, derived from `provisions` (never hand-typed). */
  excerpt: string[];
  /** Our plain-language summary. */
  plain: string;
  /** Extra retrieval vocabulary (not legal text). */
  keywords: string[];
}

const CHECKED = "2026-11-20";

const NOTES: Record<string, string> = {
  REG55: "Temporary rule limited to April 1 – June 30, 2020. It does not regulate late fees today.",
};

export const INSTRUMENTS: Record<string, Instrument> = {
  ...Object.fromEntries(
    CORPUS_INSTRUMENTS.map((i) => [
      i.id,
      { id: i.id, title: i.title, citation: i.citation, kind: i.kind, url: i.url, currentAsOf: i.currentAsOf, checked: CHECKED, attribution: i.attribution, scopeRole: i.scopeRole, note: NOTES[i.id] },
    ]),
  ),
  CPLEA_DEPOSITS: {
    id: "CPLEA_DEPOSITS",
    title: "Security Deposits (LandlordAndTenant.org, CPLEA)",
    citation: "CPLEA guidance, Jan. 2024",
    kind: "guidance",
    url: "https://www.landlordandtenant.org/security-deposits/",
    checked: "2026-11-19",
  },
  CPLEA_FEES: {
    id: "CPLEA_FEES",
    title: "Housing: Fees (CPLEA)",
    citation: "CPLEA guidance",
    kind: "guidance",
    url: "https://www.cplea.ca/housing/fees/",
    checked: "2026-11-19",
  },
  CPLEA_RENT: {
    id: "CPLEA_RENT",
    title: "Housing: Rent Increases (CPLEA)",
    citation: "CPLEA guidance, 2025",
    kind: "guidance",
    url: "https://www.cplea.ca/housing/rent-increases/",
    checked: "2026-11-19",
  },
};

/** "RTA-s23(4)(a)" -> "s. 23(4)(a)" */
export function provisionLabel(id: string): string {
  return id.replace(/^[A-Z0-9]+-s/, "s. ");
}

type CardInput = Omit<Authority, "excerpt">;

const CARDS: CardInput[] = [
  {
    id: "RTA-s2",
    instrumentId: "RTA",
    section: "s. 2",
    heading: "Application of Act",
    provisions: ["RTA-s2(1)", "RTA-s2(2)", "RTA-s2(2)(a)", "RTA-s2(2)(b)", "RTA-s2(2)(c)", "RTA-s2(2)(d)", "RTA-s2(2)(e)"],
    plain:
      "The Act covers residential tenancies in Alberta. Some arrangements are excluded, such as mobile home sites, mixed business-and-home premises under one agreement, and renting a room in a home the landlord lives in.",
    keywords: ["application", "residential", "premises", "excluded", "commercial", "business", "mobile home", "hotel", "student", "roommate"],
  },
  {
    id: "RTA-s3",
    instrumentId: "RTA",
    section: "s. 3",
    heading: "Waiver void; required statement",
    provisions: ["RTA-s3(1)", "RTA-s3(2)"],
    plain:
      "A tenant cannot sign away rights the Act gives them. A clause that says the tenant waives the Act has no effect, and written leases must say the Act prevails over conflicting terms.",
    keywords: ["waive", "waiver", "release", "rights", "protections", "void", "agreement", "prevails", "governed"],
  },
  {
    id: "RTA-s8",
    instrumentId: "RTA",
    section: "s. 8",
    heading: "Monthly periodic tenancy — notice to terminate",
    provisions: ["RTA-s8(1)", "RTA-s8(1)(a)", "RTA-s8(1)(b)"],
    plain:
      "In a month-to-month tenancy, a tenant can end the tenancy with one full tenancy month of written notice (given on or before the first day of the month, effective the last day).",
    keywords: ["terminate", "termination", "notice", "monthly", "periodic", "month-to-month", "move out", "end", "tenant notice"],
  },
  {
    id: "RTA-s14",
    instrumentId: "RTA",
    section: "s. 14",
    heading: "Rent increase — notice and timing",
    provisions: ["RTA-s14(1)", "RTA-s14(1)(a)", "RTA-s14(1)(b)", "RTA-s14(1)(c)", "RTA-s14(4)", "RTA-s14(6)"],
    plain:
      "For a month-to-month tenancy, the landlord must give at least 3 full tenancy months of written notice before rent goes up, and increases can't happen more often than the prescribed time (at least one year).",
    keywords: ["rent", "increase", "raise", "notice", "tenancy months", "periodic", "monthly", "weekly", "90 days"],
  },
  {
    id: "RTA-s15",
    instrumentId: "RTA",
    section: "s. 15",
    heading: "Fixed term tenancy ends without notice",
    provisions: ["RTA-s15"],
    plain:
      "A fixed-term lease ends on its end date. A clause requiring the tenant to give notice to end a fixed-term lease (or else be renewed) conflicts with this section.",
    keywords: ["fixed term", "end", "expiry", "notice", "terminate", "renew", "automatic renewal", "end date"],
  },
  {
    id: "RTA-s16",
    instrumentId: "RTA",
    section: "s. 16",
    heading: "Landlord's covenants",
    provisions: ["RTA-s16", "RTA-s16(a)", "RTA-s16(b)", "RTA-s16(c)"],
    plain:
      "Every residential lease includes the landlord's promise that the home meets at least minimum public-health housing standards, and that the landlord won't significantly disturb the tenant's peaceful enjoyment.",
    keywords: ["repair", "repairs", "maintain", "maintenance", "minimum standards", "public health", "as is", "condition", "heat", "peaceful enjoyment"],
  },
  {
    id: "RTA-s22",
    instrumentId: "RTA",
    section: "s. 22",
    heading: "Assignment and sublease",
    provisions: ["RTA-s22(1)", "RTA-s22(2)", "RTA-s22(6)"],
    plain:
      "Subletting or assigning needs the landlord's written consent, but the landlord can only refuse for reasonable grounds and can't charge a fee for giving consent.",
    keywords: ["sublet", "sublease", "assign", "assignment", "consent", "subtenant", "refuse", "fee", "roommate"],
  },
  {
    id: "RTA-s23",
    instrumentId: "RTA",
    section: "s. 23",
    heading: "Landlord's right of entry",
    provisions: ["RTA-s23(2)", "RTA-s23(2)(a)", "RTA-s23(2)(b)", "RTA-s23(4)", "RTA-s23(4)(a)", "RTA-s23(4)(c)", "RTA-s23(5)"],
    plain:
      "Without the tenant's consent, a landlord can enter only for listed reasons (like repairs or inspections) after at least 24 hours' written notice, between 8 a.m. and 8 p.m. Entry without notice is limited to emergencies or abandonment.",
    keywords: ["entry", "enter", "access", "inspect", "inspection", "notice", "hours", "24 hours", "emergency", "showing", "8 a.m.", "8 p.m."],
  },
  {
    id: "RTA-s27",
    instrumentId: "RTA",
    section: "s. 27",
    heading: "Tenant's breach — landlord's damages and mitigation",
    provisions: ["RTA-s27(4)"],
    plain:
      "If a tenant ends a fixed-term lease early, the landlord may claim actual losses but must try to reduce them (for example by re-renting). The Act does not set a fixed lease-break fee.",
    keywords: ["break", "lease break", "early termination", "damages", "mitigate", "penalty", "liquidated", "re-rent", "abandon"],
  },
  {
    id: "RTA-s43",
    instrumentId: "RTA",
    section: "s. 43",
    heading: "Security deposit — maximum and no increase",
    provisions: ["RTA-s43(1)", "RTA-s43(2)"],
    plain:
      "A security deposit can't be more than one month's rent, and the landlord can't require the tenant to top it up later.",
    keywords: ["security deposit", "deposit", "damage deposit", "one month's rent", "maximum", "increase", "additional deposit"],
  },
  {
    id: "RTA-s45",
    instrumentId: "RTA",
    section: "s. 45",
    heading: "Interest on security deposit",
    provisions: ["RTA-s45(1)", "RTA-s45(2)"],
    plain:
      "Landlords must pay interest on security deposits at the government-set rate, either yearly or (if agreed in writing) at the end of the tenancy.",
    keywords: ["interest", "deposit", "security deposit", "annually", "rate", "trust account"],
  },
  {
    id: "RTA-s46",
    instrumentId: "RTA",
    section: "s. 46",
    heading: "Return of security deposit",
    provisions: ["RTA-s46(2)", "RTA-s46(2)(a)", "RTA-s46(2)(b)", "RTA-s46(2)(c)", "RTA-s46(5)", "RTA-s46(6)"],
    plain:
      "Within 10 days after the tenant moves out, the landlord must return the deposit or send the balance with a statement of deductions. Normal wear and tear can't be deducted, and damage deductions need proper move-in/move-out inspection reports.",
    keywords: ["return", "refund", "deposit", "10 days", "statement of account", "deduction", "wear and tear", "non-refundable", "inspection", "move out"],
  },
  {
    id: "REG211-s3",
    instrumentId: "REG211",
    section: "s. 3",
    heading: "Rent increase timing",
    provisions: ["REG211-s3(1)", "REG211-s3(1)(a)", "REG211-s3(1)(b)", "REG211-s3(3)"],
    plain:
      "In a periodic tenancy, rent can go up at most once every 365 days. In a fixed-term lease of one year or longer, rent can't be increased during the term.",
    keywords: ["rent", "increase", "365 days", "once a year", "every six months", "fixed term", "during the term", "periodic"],
  },
  {
    id: "REG190-s2",
    instrumentId: "REG190",
    section: "s. 2",
    heading: "Security deposit interest rate",
    provisions: ["REG190-s2"],
    plain:
      "The interest rate landlords must pay on security deposits (RTA s. 45) is set each year by a formula in this regulation. Waiving interest is not something the lease can do.",
    keywords: ["interest", "rate", "deposit", "security deposit", "annual", "prescribed rate"],
  },
  {
    id: "REG55-s2",
    instrumentId: "REG55",
    section: "s. 2",
    heading: "Late fees (temporary 2020 rule)",
    provisions: ["REG55-s2"],
    plain:
      "This was a temporary 2020 rule. We did not find a current Alberta statute or regulation that sets a general limit on late-payment fees, so this tool does not draw conclusions about late fees.",
    keywords: ["late fee", "late payment", "penalty", "NSF", "late rent", "charge"],
  },
  {
    id: "CPLEA-deposits",
    instrumentId: "CPLEA_DEPOSITS",
    section: "Security deposits",
    heading: "Guidance: security deposits",
    provisions: [],
    plain:
      "CPLEA's plain-language guide explains deposit limits, trust accounts, interest, inspections and the 10-day return timeline.",
    keywords: ["deposit", "trust", "interest", "return", "inspection"],
  },
  {
    id: "CPLEA-fees",
    instrumentId: "CPLEA_FEES",
    section: "Fees",
    heading: "Guidance: rental fees",
    provisions: [],
    plain:
      "CPLEA's fee resources discuss late-payment fees, lease-break fees and parking fees under Alberta law. Fee terms often depend on facts this tool can't verify.",
    keywords: ["fee", "late fee", "lease break", "parking", "non-refundable fee", "incentive"],
  },
  {
    id: "CPLEA-rent",
    instrumentId: "CPLEA_RENT",
    section: "Rent increases",
    heading: "Guidance: rent increases",
    provisions: [],
    plain: "CPLEA's tip sheet sets out the rules a landlord must follow to increase rent.",
    keywords: ["rent", "increase", "notice"],
  },
];

export const AUTHORITIES: Authority[] = CARDS.map((c) => ({
  ...c,
  excerpt: c.provisions.map((id) => {
    const t = PROVISION_TEXT[id];
    if (t === undefined) throw new Error(`Authority ${c.id} cites ${id}, which is not in the verified index.`);
    // A lead-in whose sub-clauses aren't quoted is marked as continuing, so it never reads as complete.
    const continues = !/[.;]$/.test(t.trim()) && !c.provisions.some((p) => p.startsWith(`${id}(`));
    return `${provisionLabel(id)}: ${t}${continues ? " […]" : ""}`;
  }),
}));

export const AUTHORITY_BY_ID: Record<string, Authority> = Object.fromEntries(AUTHORITIES.map((a) => [a.id, a]));

export function citationFor(id: string): string {
  const a = AUTHORITY_BY_ID[id];
  if (!a) throw new Error(`Unknown authority ${id}`);
  const inst = INSTRUMENTS[a.instrumentId];
  if (inst.kind === "guidance") return inst.title;
  const short = inst.id === "RTA" ? "RTA" : inst.citation;
  return `${short} ${a.section}`;
}

/** Help resources shown with no-clear-match results and failures. */
export const RESOURCES = [
  {
    id: "rtdrs",
    title: "Residential Tenancy Dispute Resolution Service (Government of Alberta)",
    url: "https://www.alberta.ca/residential-tenancy-dispute-resolution-service",
  },
  {
    id: "alberta-renting",
    title: "Information for landlords and tenants (Government of Alberta)",
    url: "https://www.alberta.ca/information-for-landlords-and-tenants",
  },
  { id: "cplea", title: "CPLEA — Housing law information", url: "https://www.cplea.ca/housing/" },
  { id: "lt-org", title: "LandlordAndTenant.org (CPLEA)", url: "https://www.landlordandtenant.org/" },
  {
    id: "legal-help",
    title: "Find legal help — Law Society of Alberta Lawyer Referral",
    url: "https://www.lawsociety.ab.ca/public/lawyer-referral/",
  },
] as const;
