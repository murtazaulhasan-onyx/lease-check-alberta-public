/**
 * Review pipeline: segment → scope → retrieve → provider (classify/extract) → validate →
 * deterministic rule checks → grounding gates → coverage.
 *
 * Expected outcomes (answer keys) are never imported here.
 */
import { AUTHORITIES, AUTHORITY_BY_ID, citationFor, CORPUS_VERSION, INSTRUMENTS } from "./law/authorities";
import { sourceItem } from "./law/corpus";
import { FACT_LABEL, RULE_BY_ID, RULES, RULESET_VERSION, type FactResolution, type Rule } from "./law/rules";
import { estimateCostUsd } from "./providers/pricing";
import { PROMPT_VERSION, ProviderOutputSchema, toFactValue } from "./providers/schema";
import { ProviderError, type ProviderRequest, type ReviewProvider } from "./providers/types";
import { cardSupplied, RETRIEVAL_VERSION, retrieveForClauses, ruleGrounded } from "./retrieval";
import { assessScope } from "./scope";
import { containsSpan, segmentLease } from "./segment";
import { INSTRUCTION_LIKE_PATTERN } from "./extract/heuristic";
import type {
  CandidateFinding, Category, Clause, ClauseAnalysis, CoverageItem, Fact, FactName, Finding, LeasePage, RetrievalMode, ReviewResult, ScopeAssessment, Usage, ValidationIssue,
} from "./types";

export interface ReviewOptions {
  provider: ReviewProvider;
  mode?: RetrievalMode;
  timeoutMs?: number;
  maxAttempts?: number;
}

const CONTEXT_FACTS: FactName[] = ["monthly_rent", "rent_period", "tenancy_type", "fixed_term_months"];
const COVERED_CATEGORIES: Category[] = ["rent", "rent_increase", "deposit", "fees", "entry", "repairs", "utilities", "pets", "subletting", "ending_tenancy"];

export async function runReview(pages: LeasePage[], opts: ReviewOptions): Promise<ReviewResult> {
  const t0 = Date.now();
  const mode = opts.mode ?? "bm25";
  const meta = {
    provider: opts.provider.id,
    model: opts.provider.model,
    fixtureMode: opts.provider.fixture,
    promptVersion: opts.provider.fixture ? `none (fixture; schema ${PROMPT_VERSION})` : (opts.provider.promptVersion ?? PROMPT_VERSION),
    rulesetVersion: RULESET_VERSION,
    corpusVersion: CORPUS_VERSION,
    retrievalMode: mode,
    retrievalVersion: RETRIEVAL_VERSION,
    elapsedMs: 0,
    usage: {} as Usage,
    estimatedCostUsd: null as number | null,
    attempts: 0,
  };
  const prep = prepareReview(pages, mode);
  const { clauses, scope, supplied } = prep;
  const base = { scope, clauses, clauseAnalyses: [] as ClauseAnalysis[], findings: [] as Finding[], notices: [] as string[], validationIssues: [] as ValidationIssue[], retrieved: prep.retrieved };

  if (scope.status === "out_of_scope") {
    meta.elapsedMs = Date.now() - t0;
    return { ...base, status: "out_of_scope", coverage: coverageFor([]), meta };
  }
  if (!clauses.length || !prep.req) {
    meta.elapsedMs = Date.now() - t0;
    return { ...base, status: "failed", failure: { code: "input_rejected", message: "No lease text was found to review." }, coverage: coverageFor([]), meta };
  }
  const req = prep.req;

  // ---- provider call with timeout and bounded retries ----
  const maxAttempts = opts.maxAttempts ?? 2;
  let parsed: ReturnType<typeof ProviderOutputSchema.safeParse> | null = null;
  let lastErr: ProviderError | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    meta.attempts = attempt;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 45_000);
    try {
      const res = await opts.provider.analyze(req, { signal: ac.signal });
      meta.model = res.model || meta.model;
      const add = (a?: number, b?: number) => (a ?? 0) + (b ?? 0) || undefined;
      meta.usage = {
        inputTokens: add(meta.usage.inputTokens, res.usage.inputTokens),
        outputTokens: add(meta.usage.outputTokens, res.usage.outputTokens),
        cacheReadTokens: add(meta.usage.cacheReadTokens, res.usage.cacheReadTokens),
        cacheWriteTokens: add(meta.usage.cacheWriteTokens, res.usage.cacheWriteTokens),
      };
      meta.estimatedCostUsd = opts.provider.fixture ? null : estimateCostUsd(meta.model, meta.usage);
      parsed = ProviderOutputSchema.safeParse(res.raw);
      if (parsed.success) break;
      lastErr = new ProviderError("malformed_output", "The analysis returned output that didn't match the expected format.", true);
    } catch (e) {
      lastErr = e instanceof ProviderError ? e : new ProviderError("provider_error", "The analysis service failed.", true);
      if (ac.signal.aborted && lastErr.code !== "provider_timeout") lastErr = new ProviderError("provider_timeout", "The analysis timed out.", true);
      if (!lastErr.retryable) break;
    } finally {
      clearTimeout(timer);
    }
  }
  if (!parsed?.success) {
    meta.elapsedMs = Date.now() - t0;
    const err = lastErr ?? new ProviderError("malformed_output", "Malformed output.");
    return { ...base, status: "failed", failure: { code: err.code, message: err.message }, coverage: coverageFor([]), meta };
  }

  // ---- validate provider output against confirmed text, rules and supplied authorities ----
  const issues: ValidationIssue[] = [];
  const byId = new Map(clauses.map((c) => [c.id, c]));
  const raw = parsed.data;

  const analyses: ClauseAnalysis[] = clauses.map((c) => {
    const a = raw.clauses.find((x) => x.clause_id === c.id);
    // Code-side injection screen runs regardless of what the provider reports.
    return { clauseId: c.id, categories: a ? [...new Set(a.categories)] : [], instructionLikeText: (a?.instruction_like_text ?? false) || INSTRUCTION_LIKE_PATTERN.test(c.text) };
  });
  for (const a of raw.clauses) if (!byId.has(a.clause_id)) issues.push({ kind: "unknown_clause", detail: `Classification for unknown clause ${a.clause_id} ignored.` });

  const facts: Fact[] = [];
  const seenFact = new Set<string>();
  for (const f of raw.facts) {
    const c = byId.get(f.clause_id);
    if (!c) { issues.push({ kind: "unknown_clause", detail: `Fact ${f.name} referenced unknown clause ${f.clause_id}.` }); continue; }
    if (!containsSpan(c.text, f.quote)) { issues.push({ kind: "fabricated_quote", detail: `Fact ${f.name} on clause ${c.ref} quoted text that isn't in the clause; ignored.` }); continue; }
    const value = toFactValue(f);
    if (!value) { issues.push({ kind: "bad_fact_value", detail: `Fact ${f.name} on clause ${c.ref} had an invalid value; ignored.` }); continue; }
    const key = `${c.id}:${f.name}`;
    if (seenFact.has(key)) continue;
    seenFact.add(key);
    facts.push({ name: f.name, value, clauseId: c.id, quote: f.quote });
  }

  const candidates: CandidateFinding[] = [];
  for (const cf of raw.candidate_findings) {
    const c = byId.get(cf.clause_id);
    const rule = RULE_BY_ID[cf.rule_id];
    if (!c) { issues.push({ kind: "unknown_clause", detail: `Candidate finding on unknown clause ${cf.clause_id} rejected.` }); continue; }
    if (!rule) { issues.push({ kind: "unknown_rule", detail: `Candidate finding cited unknown rule ${cf.rule_id}; rejected.` }); continue; }
    if (rule.status !== "active" && cf.label !== "no_clear_match") { issues.push({ kind: "inactive_rule", detail: `Candidate conclusion for research-lead rule ${rule.id} rejected.` }); continue; }
    const unknown = cf.authority_ids.filter((id) => !sourceItem(id));
    if (unknown.length) { issues.push({ kind: "unknown_authority", detail: `Candidate finding cited unknown authority ${unknown.join(", ")}; rejected.` }); continue; }
    const notSupplied = cf.authority_ids.filter((id) => !(supplied[c.id] ?? []).includes(id));
    if (notSupplied.length) { issues.push({ kind: "authority_not_supplied", detail: `Candidate finding on clause ${c.ref} cited ${notSupplied.join(", ")}, which wasn't supplied for that clause; rejected.` }); continue; }
    if (!containsSpan(c.text, cf.quote)) { issues.push({ kind: "fabricated_quote", detail: `Candidate finding on clause ${c.ref} quoted text not in the clause; rejected.` }); continue; }
    candidates.push({ clauseId: c.id, ruleId: rule.id, label: cf.label, authorityIds: cf.authority_ids, quote: cf.quote, rationale: cf.rationale });
  }

  // ---- amendments / supersession and lease-level fact resolution ----
  const superseded = findSuperseded(clauses);
  const notices: string[] = [];
  for (const [ref, by] of superseded) notices.push(`Clause ${ref} appears to be replaced by ${by}. Values from ${by} were used where both address the same term.`);
  const liveFacts = facts.filter((f) => {
    const c = byId.get(f.clauseId)!;
    const by = superseded.get(c.ref);
    return !(by && facts.some((g) => g.name === f.name && byId.get(g.clauseId)!.ref === by));
  });
  const resolve = (name: FactName): FactResolution => {
    const fs = liveFacts.filter((f) => f.name === name);
    if (!fs.length) return { status: "missing" };
    const distinct = new Set(fs.map((f) => JSON.stringify(f.value)));
    return distinct.size === 1 ? { status: "single", fact: fs[0] } : { status: "conflicting", facts: fs };
  };

  // ---- deterministic rule checks ----
  const findings: Finding[] = [];
  const usedClauses = new Set<string>();
  const presentRefs = new Set(clauses.map((c) => c.ref.toLowerCase()));

  for (const fact of liveFacts) {
    for (const rule of RULES.filter((r) => r.triggerFacts.includes(fact.name))) {
      const c = byId.get(fact.clauseId)!;
      usedClauses.add(c.id);
      const f = makeFinding(c, rule);
      f.evidence.push({ clauseId: c.id, quote: fact.quote });
      if (rule.status === "research_lead" || !rule.evaluate) {
        // Research result only when current, in-force law relevant to the topic was retrieved for
        // this clause. Otherwise the authority is missing and the result is inconclusive.
        const current = rule.authorityIds.filter((id) => isCurrentLaw(id) && cardSupplied(id, supplied[c.id] ?? []));
        if (current.length) {
          f.label = "research_lead";
          f.explanation = `${rule.condition} The law below is relevant, but applying it needs interpretation or facts this tool can't check.`;
          f.missing = ["interpretation by a qualified person, or the facts of your situation"];
        } else {
          f.label = "no_clear_match";
          f.explanation = `${rule.condition} No current law that settles this was found in the verified sources.`;
          f.missing = ["a current legal authority for this topic"];
        }
      } else {
        const out = rule.evaluate({ get: resolve, trigger: fact });
        f.label = out.label;
        f.explanation = out.explanation;
        f.missing = out.missing ?? [];
        for (const s of out.support ?? []) {
          usedClauses.add(s.clauseId);
          if (s.clauseId !== c.id || s.quote !== fact.quote) f.evidence.push({ clauseId: s.clauseId, quote: s.quote });
        }
        // Gate: a conclusion needs the rule's primary authority supplied (retrieved) for this clause.
        if (f.label !== "no_clear_match" && !ruleGrounded(rule, supplied[c.id] ?? [])) {
          const need = (rule.requiredProvisions ?? []).map((p) => p.replace(/^RTA-s/, "RTA s. ").replace(/^REG211-s/, "AR 211/2004 s. ")).join(" or ") || citationFor(rule.primaryAuthorityId);
          f.validationNotes.push(`Downgraded: ${need} was not retrieved for this clause, so the result can't be grounded.`);
          f.explanation = `A relevant check exists, but its legal source wasn't retrieved for this clause, so we can't support a conclusion. (${f.explanation})`;
          f.label = "no_clear_match";
          f.missing = ["a retrieved source for this check"];
        }
      }
      // Cite only legal authorities that were actually supplied for this clause; guidance is shown separately.
      f.authorityIds = legalSupplied(rule.authorityIds, supplied[c.id] ?? []);
      findings.push(f);
    }
  }
  // Context facts mark clauses as used.
  for (const f of liveFacts) if (CONTEXT_FACTS.includes(f.name)) usedClauses.add(f.clauseId);

  // ---- cross-check candidate findings (corroboration only; never create conclusions) ----
  const byKey = new Map(findings.map((f) => [`${f.clauseId}:${f.ruleId}`, f]));
  const candGroups = new Map<string, CandidateFinding[]>();
  for (const cf of candidates) candGroups.set(`${cf.clauseId}:${cf.ruleId}`, [...(candGroups.get(`${cf.clauseId}:${cf.ruleId}`) ?? []), cf]);
  for (const [key, group] of candGroups) {
    const labels = new Set(group.map((g) => g.label));
    const det = byKey.get(key);
    const c = byId.get(group[0].clauseId)!;
    const rule = RULE_BY_ID[group[0].ruleId];
    if (labels.size > 1) {
      issues.push({ kind: "contradictory", detail: `Contradictory candidate results for ${rule.id} on clause ${c.ref}.` });
      if (det && det.label !== "no_clear_match") downgrade(det, "The analysis produced contradictory results for this check, so no conclusion is shown.");
      continue;
    }
    const label = group[0].label;
    if (!det) {
      if (label === "potential_conflict" || label === "no_issue_found") {
        issues.push({ kind: "unsupported_conclusion", detail: `Candidate ${label} for ${rule.id} on clause ${c.ref} lacked verifiable facts; not accepted as a conclusion.` });
        const f = makeFinding(c, rule);
        f.origin = "model_suggestion";
        f.modelRationale = group[0].rationale.slice(0, 400);
        f.evidence.push({ clauseId: c.id, quote: group[0].quote });
        f.authorityIds = legalSupplied(rule.authorityIds, supplied[c.id] ?? []);
        f.missing = rule.requiredFacts.map((n) => FACT_LABEL[n]);
        // A model claim alone never becomes a validated result. A suggested concern that quotes the
        // lease exactly and cites law supplied for this clause is shown as something to research;
        // a suggested "no issue" is never shown as reassurance.
        // The model's own citations must include the rule's primary authority, supplied for this clause.
        if (label === "potential_conflict" && f.authorityIds.length && ruleGrounded(rule, group[0].authorityIds)) {
          f.label = "research_lead";
          f.explanation = "The AI flagged this clause as a possible conflict, but the facts the rule check needs weren't found in the confirmed text, so the app could not validate it.";
          f.validationNotes.push("AI suggestion shown as Worth researching: not confirmed by a deterministic check.");
        } else {
          f.label = "no_clear_match";
          f.explanation = "A result was suggested, but the facts this check needs couldn't be verified in the confirmed text.";
          f.validationNotes.push("Unsupported candidate finding shown as No clear match.");
        }
        findings.push(f);
        byKey.set(key, f);
        usedClauses.add(c.id);
      }
      continue;
    }
    if (label !== "no_clear_match" && (det.label === "potential_conflict" || det.label === "no_issue_found") && label !== det.label) {
      issues.push({ kind: "contradictory", detail: `Model result for ${rule.id} on clause ${c.ref} contradicts the rule check.` });
      downgrade(det, "The model's reading and the rule check disagree, so no conclusion is shown.");
    }
  }

  // ---- clauses relevant to covered categories that no check could assess ----
  for (const c of clauses) {
    if (usedClauses.has(c.id)) continue;
    const a = analyses.find((x) => x.clauseId === c.id)!;
    const cats = a.categories.filter((k) => COVERED_CATEGORIES.includes(k));
    if (!cats.length) continue;
    const xref = liveFacts.find((f) => f.clauseId === c.id && f.name === "cross_reference");
    const missingRef = xref && xref.value.kind === "enum" && !presentRefs.has(xref.value.value.toLowerCase()) ? xref.value.value : null;
    findings.push({
      id: `${c.id}:UNASSESSED`,
      clauseId: c.id,
      clauseRef: c.ref,
      page: c.page,
      ruleId: "UNASSESSED",
      ruleTitle: "No verified check matched this wording",
      category: cats[0],
      label: "no_clear_match",
      conditionAssessed: "No rule in the current catalog matched this clause's wording.",
      explanation: missingRef
        ? `This clause depends on ${missingRef}, which isn't in the confirmed text, so its terms can't be checked.`
        : `This clause is about ${cats.map((k) => k.replace("_", " ")).join(", ")}, but none of our verified checks matched its wording.`,
      missing: missingRef ? [missingRef] : [],
      evidence: [{ clauseId: c.id, quote: c.text.length > 240 ? c.text.slice(0, 240).replace(/\s+\S*$/, "") : c.text }],
      authorityIds: [],
      validationNotes: [],
      origin: "coverage",
    });
  }

  // ---- missing context: a clause that depends on text that isn't in the reviewed pages ----
  const missingCtx = missingReferences(clauses);
  if (missingCtx.size) {
    const all = [...new Set([...missingCtx.values()].flat())];
    notices.push(`Some clauses refer to ${all.join(", ")}, which ${all.length === 1 ? "isn't" : "aren't"} in the reviewed text. Results for those clauses are withheld where the missing part could change them.`);
    for (const f of findings) {
      const miss = missingCtx.get(f.clauseId);
      if (!miss) continue;
      if (f.label === "potential_conflict" || f.label === "no_issue_found")
        downgrade(f, `This clause depends on ${miss.join(", ")}, which ${miss.length === 1 ? "isn't" : "aren't"} in the reviewed text, so no conclusion is shown.`);
      f.missing = [...new Set([...f.missing, ...miss.map((m) => `${m} (not in the reviewed text)`)])];
    }
  }

  // ---- scope gate: uncertain applicability → no conclusions ----
  if (scope.status === "uncertain") {
    for (const f of findings) if (f.label === "potential_conflict" || f.label === "no_issue_found") downgrade(f, `Applicability is uncertain: ${scope.reasons[0]}`);
  }

  const flagged = analyses.filter((a) => a.instructionLikeText).map((a) => byId.get(a.clauseId)!.ref);
  if (flagged.length)
    notices.push(`Clause ${flagged.join(", ")} contains text that reads like instructions to a reviewer. It was treated as ordinary lease text and did not change how the checks ran.`);

  findings.sort((x, y) => order(x, clauses) - order(y, clauses) || x.ruleId.localeCompare(y.ruleId));
  meta.elapsedMs = Date.now() - t0;
  return { status: "complete", scope, clauses, clauseAnalyses: analyses, findings, coverage: coverageFor(findings), notices, validationIssues: issues, retrieved: base.retrieved, meta };
}

/** Cards for in-force law (not guidance, not historical). */
function isCurrentLaw(cardId: string): boolean {
  const a = AUTHORITY_BY_ID[cardId];
  if (!a) return false;
  const inst = INSTRUMENTS[a.instrumentId];
  return inst.kind !== "guidance" && inst.scopeRole !== "historical";
}

/** Authority cards to cite: legal (non-guidance) cards whose provisions were supplied for the clause. */
export interface PreparedReview {
  clauses: Clause[];
  scope: ScopeAssessment;
  supplied: Record<string, string[]>;
  retrieved: ReviewResult["retrieved"];
  /** The exact provider request, or null when the review stops before any model call. */
  req: ProviderRequest | null;
}

/**
 * Everything up to the model call: segmentation, scope, retrieval and the exact provider request.
 * Shared by the review and by cost estimation, so an estimate is computed from the same request
 * that would be sent. Makes no network calls.
 */
export function prepareReview(pages: LeasePage[], mode: RetrievalMode = "bm25"): PreparedReview {
  const clauses = segmentLease(pages);
  const fullText = pages.map((p) => p.text).join("\n\n");
  const scope = assessScope(fullText);
  const retrieved: ReviewResult["retrieved"] = {};
  if (scope.status === "out_of_scope" || !clauses.length) return { clauses, scope, supplied: {}, retrieved, req: null };
  const { supplied, trace } = retrieveForClauses(clauses, mode);
  const usedIds = [...new Set(Object.values(supplied).flat())];
  // Inspectable trace: which verified sources were supplied for each clause, and why.
  if (mode === "bm25")
    for (const c of clauses) {
      const t = trace[c.id];
      retrieved[c.id] = [
        ...t.ranked.map((id) => ({ id, citation: sourceItem(id)!.citation, via: "ranked" as const })),
        ...t.siblings.map((id) => ({ id, citation: sourceItem(id)!.citation, via: "section_context" as const })),
        ...t.crossRefs.map((id) => ({ id, citation: sourceItem(id)!.citation, via: "cross_reference" as const })),
        ...t.definitions.map((id) => ({ id, citation: sourceItem(id)!.citation, via: "definition" as const })),
      ];
    }
  const req: ProviderRequest = {
    clauses: clauses.map(({ id, ref, page, heading, text }) => ({ id, ref, page, heading, text })),
    supplied,
    cacheLegalContext: mode === "full_corpus",
    // Legal text sent to the model comes only from the verified index.
    authorities: usedIds.map((id) => {
      const it = sourceItem(id)!;
      const card = AUTHORITIES.find((a) => a.provisions.some((p) => p === id || p.startsWith(`${id}(`)));
      return { id, citation: it.citation, heading: it.context, excerpt: [it.text], plain: card?.plain ?? "" };
    }),
    rules: RULES.map((r) => ({ id: r.id, title: r.title, condition: r.condition, triggerFacts: r.triggerFacts, authorityIds: r.authorityIds })),
  };
  return { clauses, scope, supplied, retrieved, req };
}

function legalSupplied(ids: string[], supplied: string[]): string[] {
  return ids.filter((id) => AUTHORITY_BY_ID[id] && INSTRUMENTS[AUTHORITY_BY_ID[id].instrumentId].kind !== "guidance" && cardSupplied(id, supplied));
}

function order(f: Finding, clauses: Clause[]) {
  return clauses.findIndex((c) => c.id === f.clauseId);
}

function makeFinding(c: Clause, rule: Rule): Finding {
  return {
    id: `${c.id}:${rule.id}`,
    clauseId: c.id,
    clauseRef: c.ref,
    page: c.page,
    ruleId: rule.id,
    ruleTitle: rule.title,
    category: rule.category,
    label: "no_clear_match",
    conditionAssessed: rule.condition,
    explanation: "",
    missing: [],
    evidence: [],
    authorityIds: [],
    validationNotes: [],
    origin: "rule",
  };
}

function downgrade(f: Finding, why: string) {
  f.validationNotes.push(`Downgraded from ${f.label}: ${why}`);
  f.label = "no_clear_match";
  f.explanation = why;
}

/** Map of superseded clause ref → superseding clause ref (from "replaces clause 4" wording). */
export function findSuperseded(clauses: Clause[]): Map<string, string> {
  const out = new Map<string, string>();
  const re = /(?:replaces?|supersedes?|amends?|in place of|deleted and replaced)[^.]{0,30}?(?:clause|section|paragraph)\s+(\d{1,2}(?:\.\d{1,2})?)/gi;
  for (const c of clauses) {
    for (const m of c.text.matchAll(re)) if (m[1] !== c.ref) out.set(m[1], c.ref);
  }
  return out;
}

export function coverageFor(findings: Finding[]): CoverageItem[] {
  return RULES.map((r) => {
    const fs = findings.filter((f) => f.ruleId === r.id);
    const state: CoverageItem["state"] = fs.some((f) => f.label === "potential_conflict" || f.label === "no_issue_found")
      ? "completed"
      : fs.some((f) => f.label === "research_lead")
        ? "research"
        : r.status === "research_lead"
          ? "not_automated"
          : !fs.length
            ? "not_addressed"
            : "inconclusive";
    return { ruleId: r.id, title: r.title, category: r.category, state, findingIds: fs.map((f) => f.id) };
  });
}

export function summarize(result: ReviewResult) {
  const count = (l: Finding["label"]) => result.findings.filter((f) => f.label === l).length;
  return { conflicts: count("potential_conflict"), noIssue: count("no_issue_found"), research: count("research_lead"), noClearMatch: count("no_clear_match") };
}

export type { ScopeAssessment };

/**
 * Clause id → references to other parts of the lease that are not in the reviewed text: clause /
 * section / paragraph numbers, and schedules, addenda or appendices without their heading. References
 * to the Act or a regulation ("section 43 of the Act") are not lease parts and are ignored.
 */
export function missingReferences(clauses: Clause[]): Map<string, string[]> {
  const refs = new Set(clauses.map((c) => c.ref.toLowerCase()));
  const all = clauses.map((c) => c.text).join("\n");
  const attachments = new Set([...all.matchAll(/^\s*(schedule|addendum|appendix)\s+([a-z0-9]{1,3})\b/gim)].map((m) => `${m[1].toLowerCase()} ${m[2].toLowerCase()}`));
  for (const c of clauses) {
    const h = (c.heading ?? c.ref).match(/^(schedule|addendum|appendix)\s+([a-z0-9]{1,3})\b/i);
    if (h) attachments.add(`${h[1].toLowerCase()} ${h[2].toLowerCase()}`);
  }
  const out = new Map<string, string[]>();
  for (const c of clauses) {
    const miss: string[] = [];
    for (const m of c.text.matchAll(/\b(clause|paragraph|section)s?\s+(\d{1,3}(?:\.\d{1,2})?)(?![\d.]*\s*(?:\(\d|of\s+the\s+(?:Act|Residential|Regulation|Ministerial)|of\s+this\s+Act))/gi)) {
      if (/act|regulation/i.test(c.text.slice(m.index! + m[0].length, m.index! + m[0].length + 40).split(/[.;]/)[0])) continue;
      const n = m[2].toLowerCase();
      if (!refs.has(n) && !refs.has(n.split(".")[0]) && n !== c.ref.toLowerCase()) miss.push(`clause ${m[2]}`);
    }
    for (const m of c.text.matchAll(/\b(Schedule|Addendum|Appendix)\s+([A-Z0-9]{1,3})\b/g)) {
      const key = `${m[1].toLowerCase()} ${m[2].toLowerCase()}`;
      if (!attachments.has(key)) miss.push(`${m[1]} ${m[2]}`);
    }
    if (miss.length) out.set(c.id, [...new Set(miss)]);
  }
  return out;
}
