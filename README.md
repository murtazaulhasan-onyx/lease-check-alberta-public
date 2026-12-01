# Lease Check for Alberta Renters

A legal-information tool for people about to sign or renew an English-language **Alberta residential lease**. It finds clauses that may conflict with the *Residential Tenancies Act* (RTA) and shows your **exact lease wording** next to the **official law** and the **condition checked**. An AI model reads the lease; deterministic rules, written from the law and tested, decide every conclusion.

> **Legal information, not legal advice.** Only the listed rules are checked. A result is never a determination that a lease is legal or safe to sign.

ENTI 633 team project · Haskayne School of Business · University of Calgary · Fall 2026.

**Contents:** [Why](#why) · [What it does](#what-it-does) · [How the AI is used](#how-the-ai-is-used) · [Deployments](#hosted-and-local-versions) · [Run locally](#run-locally) · [Tests and evaluation](#tests-and-evaluation) · [Legal coverage](#legal-coverage) · [Privacy and security](#privacy-and-security) · [Limitations](#limitations) · [Sources](#sources-and-acknowledgments) · [AI use](#ai-use-disclosure) · [Licence](#licence) · [Team](#team-contribution-statement)

## Why
First-time renters, students and newcomers often sign leases containing terms the RTA overrides: deposits over one month's rent, entry on short notice, rent increases with too little notice. The law is public, but matching a clause to the right section is hard. Lease Check does that matching for a verified set of rules, and is explicit about everything it doesn't check.

## What it does
1. **Add a lease:** built-in synthetic examples, each with a **Preview lease** view (every page, a page navigator, what it exercises; no request is made until you use it). Locally or in the approved pilot: pasted text, selectable-text PDFs and multi-page phone photos, with limits shown before you start. PDFs and photos are read **in the browser**. A PDF's pages each keep their number and show whether text was found. Pages without text (scans) can be recovered with OCR on your device and proofed like photos, or left out explicitly.
2. **Confirm the text.** For photos, the image and an editable transcript sit side by side. You can reorder, rotate or replace pages, and every amount and duration is listed for checking. Any change resets confirmation, and the server enforces the same gate.
3. **Choose pages and approve.** Review all pages, the first 10, or a custom range, with an excerpt of each page. Before any paid analysis you see the expected and maximum cost, the model, the number of attempts and what is sent to Anthropic, then select **Approve analysis**. The server rebuilds the estimate, rejects stale or tampered approvals, starts one analysis per approval, and only then uses a review from the quota. A selection over the per-review limit is never cut silently: the app suggests one that fits.
4. **See results, most important first:**
   - **Potential conflict:** a deterministic rule found a term that may conflict with the law.
   - **Worth researching:** current law is relevant, but the answer needs interpretation or facts (e.g. lease-break fees under s. 27). This also covers AI-suggested concerns the rules couldn't confirm, marked *not validated*.
   - **No clear match:** facts, sources or a clear reading were missing (e.g. late fees: no current law settles them).
   - **No issue found in this check:** always shown with the exact condition checked, collapsed by default.
   - A partial review says so in the summary, the evidence view and the letter ("Reviewed pages 1–10 of 30. Pages 11–30 were not reviewed."). A clause that depends on a page or schedule that wasn't reviewed gets no conclusion, and the missing part is named.
5. **Inspect:** each result shows the lease quote, the official law (quoted from the verified index, with link and consolidation date) and the condition checked. Clause-by-clause coverage lists every clause, including ones with no result, and the law retrieved for it.
6. **Act yourself:** select validated conflicts and edit a plain-text letter to the landlord. You copy or download it and send it yourself. **Start over** clears everything.

## How the AI is used
```
confirm input → scope screen → segment clauses, resolve amendments → retrieve law per clause
  → MODEL: classify clauses, extract facts with exact quotes, propose candidates (structured output)
  → validate (quotes are exact spans; citations exist and were supplied for that clause; values well-formed)
  → deterministic rules → grade (conflict / no issue / worth researching / no clear match) → explain
```
- **The model's job** is reading. It recognises that "pop in after a quick heads-up the same morning" is an entry-notice term, extracts "$1,800" as the deposit with a quote, and suggests which rule might apply. It is read-only, sees only the confirmed lease and the supplied legal sources, has no tools, and keeps no memory.
- **The app's job** is checking. A model candidate alone never becomes a validated conflict. A suggested conflict with an exact quote that cites the right supplied law is shown as *Worth researching* and marked *AI suggestion, not validated*. A model "no issue" claim is never shown as reassurance.
- **Modes are labelled.** In **AI-assisted** mode, one line explains that the AI extracts facts and the app validates results against cited sources. **Fixture mode** (deterministic patterns, no model) is used for tests and as an offline backup. If the AI call fails, you see a failure, and the fixture backup runs only if you choose it, labelled as your choice.
- **Provider:** Anthropic API via the official SDK with structured outputs. The model is configurable; the default is `claude-sonnet-5-5`, the only model measured so far. The key is held server-side only. Every review records model, tokens, latency and estimated cost. Cost caps: pinned model, `max_tokens`, an input-size ceiling checked before any call, a fixed number of attempts, and no automatic fallback to other models on hosted deployments.
- **Retrieval:** BM25 over a verified, provision-level index of the RTA and its regulations, with section headings, cross-reference expansion (e.g. Ministerial Regulation s. 3(1) → RTA s. 14(4)) and definitions. Fixture-only retrieval comparisons are available. The full-corpus comparison using Sonnet remains pending. Details: [docs/EVALUATION.md](docs/EVALUATION.md).
- Workflow, judgment and human-approval points: [docs/WORKFLOW_AND_AGENTS.md](docs/WORKFLOW_AND_AGENTS.md).

## Hosted and local versions
**Current submission site:** [Invite-only Lease Check](https://lease-check-alberta-demo.lease-check-alberta.workers.dev/). Cloudflare Access requires an invited email. The site supports built-in synthetic samples and synthetic text, PDFs and photos supplied by testers. After consent and cost approval, selected text goes to Anthropic Sonnet 5.5. The shared quota is 10 AI reviews, capped at US$0.104 per review.

The combined site accepted a pasted synthetic lease and flagged a $2,100 deposit on $1,400 monthly rent, citing RTA s. 43(1). One Sonnet 5.5 call cost an estimated US$0.024. PDF and photo inputs are available; this hosted AI test covered pasted text. Signed-out home and review API requests redirect to sign-in. Use the local fixture build for a no-cost backup. This source package includes an inactive, fixture-only Worker template.

## Run locally
Download or clone this repository and open its directory. Requires Node 20.9+ (tested on Node 24).
```bash
npm ci
npm run dev                                   # http://localhost:3000, local mode, fixture provider
npm run build && npm run start:local          # production build, local mode (recommended for demos and recordings)
```
**Use your own Anthropic key locally.** Copy `.env.example` to `.env.local`. In that local file set `LEASE_CHECK_DEPLOYMENT=local`, `LEASE_CHECK_PROVIDER=anthropic`, and `ANTHROPIC_API_KEY` to your own key. Run `npm run dev` and open http://localhost:3000. The model defaults to Sonnet 5.5. Try a synthetic sample and review the cost estimate before approving the call. Keep `.env.local` private. Leave the provider set to `fixture` for a no-cost walkthrough.

- **Synthetic test files:** `public/fixtures/` (`pdf/L01-text.pdf`, `pdf/L05-scan.pdf` image-only, `pdf/L13-text.pdf` 8 pages, `pdf/L13-mixed.pdf` with scanned pages 7–8, `photos/L05-p1.png`, `photos/L05-p2.png`). **Use its photos** on example L05 loads the photos directly. What each fixture exercises: [docs/FIXTURES.md](docs/FIXTURES.md).
- **Run with the AI model (costs money, about US$0.03–0.07 per review):** in a PowerShell window where `ANTHROPIC_API_KEY` is set (`$env:ANTHROPIC_API_KEY = Read-Host -MaskInput 'Anthropic key'`), run `npm run build` once, then `npm run start:local:ai`. The banner then reads "AI-assisted: claude-sonnet-5-5". Text you analyze is sent to Anthropic. If the AI call fails you see a failure, and the offline fixture backup runs only if you choose it.
- **Workers runtime locally:** `npx opennextjs-cloudflare build && npx wrangler dev` (http://localhost:8787). This always runs as public or pilot, never local.
- **Windows:** if `npm ci` fails with `EPERM`, stop running dev servers first. `npm test` works whether the shell shows `c:\` or `C:\`.

## Tests and evaluation
| Command | What it checks |
|---|---|
| `npm run lint` · `npm run typecheck` | ESLint, TypeScript |
| `npm test` | 226 unit tests: cost estimate from the real request, approval binding, idempotency (including real SQLite), over-limit suggestions, partial-review disclosure, 30-page document; golden leases in three retrieval modes; model-output validation with a scripted provider (fabricated quotes, false and mismatched citations, injection, malformed output, unsupported claims); deployment boundary and Access tokens; photo confirmation; verified index and coverage; contrast |
| `npm run test:e2e` | 29 Playwright tests on production builds: sample preview with no requests, page selection, cost approval (double click, tampering, over limit; no key, no spend), partial disclosure in summary, evidence and letter, missing schedule, sample, paste, PDF (selectable, image-only, mixed, OCR recovery), photo OCR correction and invalidation, public boundary, public photo practice (requests inspected), live failure vs chosen backup, evaluation page, mobile |
| `npx tsx scripts/capacity-report.ts` | How many pages fit per input limit, and the maximum cost ([docs/CAPACITY.md](docs/CAPACITY.md)) |
| `npm run eval` | 13 synthetic leases × 3 retrieval modes against `eval/answer-key.json` (`--provider anthropic --max-usd N` for a model run) |
| `npm run eval:ocr` · `npm run eval:paired` | OCR accuracy; identity-cue pairs |

| Run against the draft synthetic answer key | Correct flags | Misses | False alarms |
|---|---:|---:|---:|
| Matched 12 leases, Sonnet 5.5 with BM25, before the provision-level fix | 21/22 | 1 | 0 |
| Matched 12 leases, fixture extraction | 19/22 | 3 | 0 |
| Later 13 leases, fixture extraction with BM25 | 23/27 | 4 | 0 |

The later run adds L13, so use the two matched 12-lease rows to compare extraction modes. See the [answer key](eval/answer-key.json), [model report](eval/results/latest-anthropic-claude-sonnet-5-5-structured.md), and [fixture report](eval/results/latest-fixture.md).

**Measured: AI model, pre-fix** (`claude-sonnet-5-5`, structured prompt, BM25 retrieval v3 with section-level grounding, tested commit `01fa48b`, 2026-11-21; not re-run after the provision-level grounding fix): **21/22 expected conflicts, 0 false alarms**, 100% citation accuracy, 65/67 clause agreement, 0 failed runs. It found 2 of the 3 held-out paraphrase conflicts (L12) that fixture mode misses. It took 8.4 s per review on average and cost about **US$0.60 for 11 reviews** at list price, including prompt-cache writes that the first report omitted. Discrepancies:
- L06: the model contradicted a correct "no issue" check, so the safeguard withheld it.
- L12: an entry-notice paraphrase missed by both retrieval and extraction.

**Measured: fixture mode** (same commit): 19/22, 0 false alarms, 64/67, retrieval recall 60/61. With L13 added (2026-11-21, BM25): 23/27, 0 false alarms, 73/81; L13's gaps are recorded in [docs/FIXTURES.md](docs/FIXTURES.md). The model has not been run on L13 or on the deduplicated prompt (`prompt-structured-2026-11-21.1`). **OCR:** CER 0.2% / 0.0% on two photo pages; the one misread changes the deposit result if uncorrected, which is why proofing is mandatory.

**Not yet measured:** the full-corpus and curated-section retrieval modes with a model, the baseline prompt, other models, the paired identity-cue test on a model, and model performance on the longer L13 fixture. The [L02 live browser smoke test](eval/results/live-smoke-L02-2026-11-21.md) is documented separately. The answer key is a draft pending owner review; held-out leases are developer-authored. Details: [docs/EVALUATION.md](docs/EVALUATION.md); also on `/evaluation`, where fixture and model results are shown separately.

## Legal coverage
- **Verified index:** the RTA and its six in-force regulations (Ministerial, Security Deposit Interest Rate, Exemption, Subsidized Public Housing, RTDRS, Domestic Violence), plus the expired 2020 late-fee regulation (historical, never retrieved). 174 sections and 1,115 provisions, parsed from the official King's Printer consolidations, audited against each table of contents, with SHA-256 provenance. Build: `npm run corpus:build`.
- **What the tool does with it:** 17 automated rules (deposits, entry, rent increases, subletting, ending the tenancy, waiver); research results for repairs, lease-break fees, tenant covenants, abandoned goods, domestic-violence termination and more; 13 topics pending rules; the rest indexed as context. The scope screen stops or blocks conclusions for commercial, mobile-home, other-province, subsidized-housing, Banff Housing Corporation and exempt premises.
- **Not covered:** case law and RTDRS decisions, minimum housing standards, late fees, incentive clawbacks, utilities, pets. See [docs/COVERAGE_MATRIX.md](docs/COVERAGE_MATRIX.md), [docs/RULE_CATALOG.md](docs/RULE_CATALOG.md) and `/sources` in the app.
- **Alberta only.** The review endpoint refuses other jurisdictions, and the app asks you to confirm when a lease mentions another province. How a second province would be added: [docs/JURISDICTIONS.md](docs/JURISDICTIONS.md). Product and commercial roadmap (hypotheses, not offers): [docs/ROADMAP.md](docs/ROADMAP.md).

## Privacy and security
- PDFs and photos are processed in the browser; only confirmed text is sent. Built-in samples send the sample ID and selected page numbers. For tester-supplied synthetic documents, selected and confirmed text is sent for analysis.
- Lease content and model output are kept out of persistent app storage, analytics, and request logs. The hosted quota database records usage counters. Worker observability is off. **Start over** clears the session and revokes image URLs.
- In fixture mode no text leaves the server. With the AI provider, confirmed text goes to Anthropic's API. Anthropic states API inputs and outputs are deleted within 30 days, and flagged content may be kept up to 2 years (checked 2026-11-20).
- Limits: 256 KB request, 60,000 characters, 30 pages, 10 MB PDF, 10 photos × 12 MB, timeout with one retry, per-client rate limit and daily cap.
- Reviews: [docs/RESPONSIBLE_USE.md](docs/RESPONSIBLE_USE.md).

## Limitations
- 17 rules; many issues aren't checked, and a small synthetic benchmark can't establish real-world accuracy.
- Fixture mode misses paraphrased terms (measured). The AI model was measured on 12 synthetic leases only, in one retrieval mode, with one prompt and one model.
- English, Alberta residential tenancies only; no handwritten documents or low-quality scans; uncertain applicability blocks conclusions.
- Rule catalog, coverage annotations and answer key are pending owner review and were **not reviewed by a lawyer**.
- Rate limiting is per Worker isolate; a hosted model needs a Cloudflare rate-limit rule and a spend cap.

### Legal text versions used by the app

Bundled index: `corpus-2026-11-20.1`. Dates below describe the official consolidations included in that snapshot. The Law & coverage page and each cited legal source card show the associated source date.

| Instrument | Consolidation current as of | Copyright |
|---|---|---|
| [Residential Tenancies Act](https://kings-printer.alberta.ca/1266.cfm?page=r17p1.cfm&leg_type=Acts&isbncln=9780779862757&display=html) (SA 2004, c R-17.1) | 2026-05-14 | © Alberta King's Printer, 2004. |
| [Residential Tenancies Ministerial Regulation](https://kings-printer.alberta.ca/1266.cfm?page=2004_211.cfm&leg_type=Regs&isbncln=9780779863686&display=html) (Alta Reg 211/2004) | 2026-06-29 | © Alberta King's Printer, 2004. |
| [Security Deposit Interest Rate Regulation](https://kings-printer.alberta.ca/1266.cfm?page=2004_190.cfm&leg_type=Regs&isbncln=9780779750269&display=html) (Alta Reg 190/2004) | 2004-09-08 | © Alberta King's Printer, 2004. |
| [Residential Tenancies Exemption Regulation](https://kings-printer.alberta.ca/1266.cfm?page=2004_189.cfm&leg_type=Regs&isbncln=9780779859733&display=html) (Alta Reg 189/2004) | 2025-12-18 | © Alberta King's Printer, 2004. |
| [Subsidized Public Housing Regulation](https://kings-printer.alberta.ca/1266.cfm?page=2004_191.cfm&leg_type=Regs&isbncln=9780779837151&display=html) (Alta Reg 191/2004) | 2023-01-01 | © Alberta King's Printer, 2004. |
| [Residential Tenancy Dispute Resolution Service Regulation](https://kings-printer.alberta.ca/1266.cfm?page=2006_098.cfm&leg_type=Regs&isbncln=9780779842490&display=html) (Alta Reg 98/2006) | 2023-04-01 | © Alberta King's Printer, 2006. |
| [Termination of Tenancy (Domestic Violence) Regulation](https://kings-printer.alberta.ca/1266.cfm?page=2016_130.cfm&leg_type=Regs&isbncln=9780779832774&display=html) (Alta Reg 130/2016) | 2022-09-27 | © Alberta King's Printer, 2016. |
| [Late Payment Fees and Penalties Regulation (historical)](https://kings-printer.alberta.ca/1266.cfm?page=2020_055.cfm&leg_type=Regs&isbncln=9780779816958&display=html) (Alta Reg 55/2020) | 2020-03-30 | © Alberta King's Printer, 2020. |

## Sources and acknowledgments
- *Residential Tenancies Act*, SA 2004, c R-17.1 (current as of 2026-05-14), and Alta Regs 211/2004, 190/2004, 189/2004, 191/2004, 98/2006, 130/2016 and 55/2020 (dates in [corpus/manifest.json](corpus/manifest.json) and the coverage matrix). © Alberta King's Printer, reproduced under its [copyright notice](https://kings-printer.alberta.ca/copyright.cfm), which permits reproduction with due diligence for accuracy. *The official Statutes and Regulations should be consulted for all purposes of interpreting and applying the law.*
- Instrument discovery: Alberta Open Government (open.alberta.ca).
- CPLEA, LandlordAndTenant.org and Government of Alberta guidance are linked and summarized, not reproduced.
- Heading typeface: Fraunces (SIL Open Font License 1.1), self-hosted from `@fontsource-variable/fraunces`.
- Open-source software: Next.js, React, OpenNext for Cloudflare, Wrangler, PDF.js (Apache-2.0), Tesseract.js and tesseract.js-core (Apache-2.0) with `@tesseract.js-data/eng`, Zod, Anthropic TypeScript SDK, Vitest, Playwright, pdf-lib, tsx (exact versions in `package.json`).

## AI use disclosure
- **In the product:** when configured, Claude (`claude-sonnet-5-5`, Anthropic API) classifies clauses and extracts facts with exact quotes under a JSON schema. Code validates every output, and deterministic rules decide every conclusion. The invite-only hosted site runs AI-assisted reviews on built-in and tester-supplied synthetic leases.
- **In development:** the team used Claude Code to assist implementation and testing, and Codex to support production deployment and verification. The team defined the scope, reviewed the evidence, and made release decisions. Repository instructions for agents: [CLAUDE.md](CLAUDE.md).
- **Course techniques:** structured prompting with a baseline comparison; lexical RAG with cross-reference expansion and a full-context comparator; deterministic validation; a fixed workflow with one bounded model step; agentic coding. **Considered, not used:** fine-tuning, embeddings, model-decided labels, an autonomous agent, and a model-directed retrieval retry (no measured need yet).

## Licence
**Not yet chosen. Pending team decision.** Until a licence is added, all rights are reserved by the authors.

## Team Contribution Statement

Created for the final project in ENTI 633: Generative AI & Prompting, Haskayne School of Business MBA, under Professor Andishe Ashjari, PhD. Lease Check was designed, built, and evaluated as a collaborative effort, with each team member leading the focus areas below:

**Murtaza Ul hasan**: Product Lead & Builder-in-chief

**Nicholas Jensen**: Integration Lead

**Melvin Sabu**: Risk Lead

**Michalina Anikiej**: Story Lead

**Mathilde Delcourt**: Test Lead

**Nafis Ahmed**: Research Lead
