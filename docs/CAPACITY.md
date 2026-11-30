# Capacity: how much of a lease fits in one paid review

Measured 2026-11-21 at commit `20e54e0` with `npx tsx scripts/capacity-report.ts` (local computation; the request is built exactly as for a paid review, and **no model call is made**). Re-run the script after any change to retrieval, prompts or limits.

## Summary
- **What drives size:** the law supplied with each clause, not the lease's words. Each clause brings about 6 to 11 provisions (BM25 top 6, short-section siblings, cross-references, definitions), so the input grows with the **number of clauses**. That includes schedule items and boilerplate (house rules, severability, signatures) that no rule checks.
- **Deduplication** (prompt `prompt-structured-2026-11-21.1`): each provision is sent once, grouped under its section heading (the heading is sent once), and each plain-language note is sent once. The per-clause list of supplied provisions is unchanged, so the record of exactly which provisions were supplied for each clause is kept. Saving: **2–7% of input**. Provision text was already sent only once per request, so most of the request is unique legal text, and deduplication cannot make a long lease fit.
- **At the current course-demo limit (24,000 input tokens, US$0.104 maximum per review):** short samples fit (L02: 17,630), but only **page 1 of 8** of L13 and **page 1 of 30** of the 30-page test document fit. The app refuses the full selection and offers the largest selection that fits; nothing is cut silently.
- **Representativeness:** L13 has 8 pages but only about 1,560 words; real long-form leases are often two to three times denser. Because size follows clause count, a denser lease with more sub-clauses would fit even less per page.
- **10-page selection:** re-estimated on the server; at 24,000 tokens it is refused and a smaller range is suggested (`long-document.test.ts`, `paid-approval.spec.ts`). With a 60,000-token pilot ceiling, the first 10 pages of the 30-page document fit (50,303 tokens, at most US$0.157).


Model claude-sonnet-5-5, list prices checked 2026-11-20 (US$2/10 per million input/output tokens), output allowance 5,600 tokens, one attempt. Upper-bound estimates; measured input has been about 0.86x the bound.

## L13 long-form synthetic lease: 8 pages, 1,558 words, 9,004 characters

| Pages | Clauses | Provisions supplied | Input upper bound before | After dedup | Saved | Max cost after (US$) |
|---|---|---|---|---|---|---|
| 1–1 | 6 | 50 | 21,266 | 20,806 | 2.2% | 0.098 |
| 1–2 | 9 | 68 | 26,703 | 25,572 | 4.2% | 0.107 |
| 1–3 | 12 | 73 | 28,028 | 26,774 | 4.5% | 0.110 |
| 1–5 | 20 | 116 | 38,445 | 36,344 | 5.5% | 0.129 |
| 1–8 | 44 | 180 | 52,175 | 48,758 | 6.5% | 0.154 |

- Cap 24,000 tokens (max US$0.104 per review): first 1 of 8 pages fit.
- Cap 40,000 tokens (max US$0.136 per review): first 5 of 8 pages fit.
- Cap 60,000 tokens (max US$0.176 per review): first 8 of 8 pages fit.

## Synthetic 30-page test document: 30 pages, 9,266 words, 54,016 characters

| Pages | Clauses | Provisions supplied | Input upper bound before | After dedup | Saved | Max cost after (US$) |
|---|---|---|---|---|---|---|
| 1–1 | 4 | 29 | 13,184 | 12,803 | 2.9% | 0.082 |
| 1–2 | 12 | 73 | 25,887 | 24,714 | 4.5% | 0.105 |
| 1–3 | 20 | 104 | 33,290 | 31,111 | 6.5% | 0.118 |
| 1–5 | 32 | 127 | 40,612 | 38,319 | 5.6% | 0.133 |
| 1–8 | 50 | 142 | 47,488 | 45,006 | 5.2% | 0.146 |
| 1–10 | 62 | 158 | 52,894 | 50,303 | 4.9% | 0.157 |
| 1–30 | 113 | 179 | 75,063 | 72,114 | 3.9% | 0.200 |

- Cap 24,000 tokens (max US$0.104 per review): first 1 of 30 pages fit.
- Cap 40,000 tokens (max US$0.136 per review): first 5 of 30 pages fit.
- Cap 60,000 tokens (max US$0.176 per review): first 15 of 30 pages fit.

## L02 (short demo sample): 1 pages, 178 words, 1,023 characters

| Pages | Clauses | Provisions supplied | Input upper bound before | After dedup | Saved | Max cost after (US$) |
|---|---|---|---|---|---|---|
| 1–1 | 7 | 49 | 19,000 | 17,630 | 7.2% | 0.091 |

- Cap 24,000 tokens (max US$0.104 per review): first 1 of 1 pages fit.
- Cap 40,000 tokens (max US$0.136 per review): first 1 of 1 pages fit.
- Cap 60,000 tokens (max US$0.176 per review): first 1 of 1 pages fit.


## Options for a higher pilot ceiling (owner decision; nothing changed)
The course demo keeps its approved limits (24,000 input tokens, 5,600 output tokens, 1 attempt, 10 reviews, US$1.04 maximum in total). The pilot's ceiling is set server-side (`LEASE_CHECK_MAX_INPUT_TOKENS`, `LEASE_CHECK_MAX_REVIEW_USD`).

| Pilot input ceiling | Max per review | L13 (8 pages) | 30-page document | Max for 10 pilot reviews |
|---|---|---|---|---|
| 24,000 (current) | US$0.104 | page 1 | page 1 | US$1.04 |
| 40,000 | US$0.136 | pages 1–5 | pages 1–5 | US$1.36 |
| 60,000 (proposed if a long-lease pilot is wanted) | US$0.176 | all 8 | pages 1–15 | US$1.76 |

Expected cost is lower than the maximum: measured input has been about 0.86 of the upper bound, and output about 2,000 tokens rather than the 5,600 allowance (L02 smoke test: about US$0.05).

## Larger lever, not implemented
Supplying law only to clauses whose topic matches an active rule (and skipping schedule rules, signatures and boilerplate) would cut the input far more than deduplication. It changes retrieval, so it needs the fixture evaluation in all modes and a model comparison on the same inputs (paid, needs approval) before it could ship.
