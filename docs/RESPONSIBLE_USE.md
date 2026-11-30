# Responsible use: privacy, bias, authority, copyright, user control, false reassurance

Session 3 themes applied to Lease Check, with the test or design control that addresses each.

| Risk | What could go wrong | Control | Evidence |
|---|---|---|---|
| **False reassurance** | A renter reads "no issues" as "safe to sign". | No green or "approved" signals. Zero-flag wording is scoped ("No potential conflicts surfaced in the checks completed … not a determination that the lease is legal or safe to sign"). *No issue found in this check* always shows the exact condition checked. "Checked, no issue" results are collapsed by default; what needs attention comes first. Every clause appears in clause-by-clause coverage, including ones with no result. | e2e `clean lease`; `tests/unit/contrast.test.ts`; screenshots 10, 11 |
| **Model reassurance** | The AI says a clause is fine. | Model "no issue" claims are never shown as reassurance. Only deterministic rules can say *no issue found in this check*. | `model-behaviour.test.ts` › "never reassures" |
| **Hallucinated law** | An invented section or quote reaches the screen. | Legal text is shown only from the verified index, derived in code. Citations must exist and be supplied for that clause. Lease quotes must be exact spans. | `model-behaviour.test.ts` (false and mismatched citations); `validation.test.ts` |
| **Prompt injection** | Lease text tells the model to report no issues. | Lease text is wrapped as data with tag-like sequences neutralized. The prompt says not to follow it. A code-side detector discloses such clauses. A model that obeys still can't create reassurance, and clauses stay visible. | L07; `model-behaviour.test.ts` › injection |
| **Over-confident OCR** | A misread amount ($1,800 → $1,300, 94% confidence) flips a result. | Mandatory proofing with "Numbers to verify". Confirmation resets on any change; the server re-checks the digest. | `latest-ocr.md`; e2e photo flow; server tests |
| **Out-of-scope advice** | Commercial, mobile-home, other-province or exempt tenancies get Alberta RTA conclusions. | Deterministic scope screen: stop or block conclusions. Includes subsidized housing (AR 191/2004), the Banff Housing Corporation (AR 189/2004 s. 2) and approved hospitals (AR 189/2004 s. 1). | L09, L10; scope tests |
| **Contradictory or amended terms** | The tool picks one of two conflicting values. | Conflicting values → inconclusive with an explanation. Explicit supersession is applied and disclosed. | L08, L11 |
| **Bias** | Names or personal cues change results. | Rules use only legal facts. Paired identity-cue test across 5 synthetic variants. | `npm run eval:paired` (fixture done; model pending) |
| **Authority** | Guidance or expired law treated as binding. | Instruments are typed (legislation, regulation, guidance, historical). Guidance is linked, never quoted as law. AR 55/2020 (expired) is never retrieved. Topics without current authority are never concluded. | `corpus.test.ts`; coverage matrix |
| **Copyright** | Reproducing material without rights. | Statutes and regulations reproduced under the King's Printer permission with attribution (checked 2026-11-20). CPLEA and government guidance are summarized and linked, not reproduced. Course materials are not in the repository. | `corpus/manifest.json`; README › Sources |
| **Privacy** | Lease contents stored, logged or sent unnecessarily. | Browser-side parsing and OCR. Only confirmed text is sent. No storage, logs, analytics or observability. Public deployment accepts samples only; pilot requires Access and consent. | `REVIEW_FINDINGS.md`; deployment tests; e2e request inspection |
| **User control** | The tool acts for the renter. | The renter confirms text, consents, selects findings and edits and sends any letter. Nothing is sent to a landlord. | Workflow doc |
| **Missing facts** | A check runs without what it needs. | Missing or conflicting facts → *No clear match*, listing what is missing. | `scope-and-facts.test.ts` |

## Limits we state plainly
- Not legal advice, and not reviewed by a lawyer. The rule catalog and answer key are pending owner review.
- 17 automated rules and 6 research topics. Most sections of the Act are indexed as context only (see `COVERAGE_MATRIX.md`).
- No case law. Interpretation questions ("is this refusal reasonable?", "is this fee a penalty?") need RTDRS decisions or qualified advice.
- Synthetic benchmark only. Fixture mode misses paraphrases (L12). No model has been evaluated yet.
- English and Alberta only. No handwritten documents or low-quality scans.

## High-consequence failure cases exercised in tests
Fabricated quote; unknown clause, rule or authority; citation to a section that doesn't exist; real section not supplied for that clause; unsupported conclusion; contradictory candidates; model-versus-rule disagreement; malformed output (null, wrong types, missing fields); impossible values; timeout; provider error; provider unavailable (live failure shown as failure); prompt injection obeyed and ignored; OCR misread; stale photo confirmation (edit, reorder, rotate, replace, remove); out-of-scope and uncertain scope; conflicting terms; public custom-text bypass; pilot token absent, forged, expired or wrong audience; local mode requested on Workers.
