# Acceptance criteria → tests

`npm test` runs 226 unit tests. `npm run test:e2e` runs 29 browser tests (Playwright, against production builds in local, public and live-failure configurations). `npm run test:live` is a separate, approval-gated L02 smoke test that makes one paid model call. Status as of 2026-11-21.

| Criterion | Test(s) | Status |
|---|---|---|
| Public API refuses custom text whatever the client sends | `deployment.test.ts` › public deployment; `server.test.ts`; `public.spec.ts` (403); Workers runtime curl (DEPLOYMENT.md) | ✅ |
| Configuration fails closed (missing, unknown, malformed pilot, local on Workers) | `deployment.test.ts` › configuration fails closed | ✅ |
| Pilot: verified Access token required; direct-host bypass refused | `deployment.test.ts` › pilot deployment (missing, forged, other key, wrong audience/issuer, expired, unsigned, allowlist); Workers runtime curl 401 | ✅ code; ⏳ live URL |
| Pilot consent version and synthetic attestation | `deployment.test.ts` › requires the current consent version | ✅ |
| OCR confirmation and invalidation, enforced at the analysis entry point | `server.test.ts` › photo confirmation (edit, order, rotation, replacement, removal, confirmed=false); `flows.spec.ts` › photo flow | ✅ |
| Public photo practice never transmits edited text | `public.spec.ts` › L05 practice (request body is exactly `{kind:"sample", sampleId:"L05"}`) | ✅ |
| Malformed provider responses and timeouts fail visibly | `validation.test.ts`; `model-behaviour.test.ts` › malformed | ✅ |
| Live provider failure shown as failure; fixture backup only by user choice, labelled | `deployment.test.ts` › fixture backup; `live-failure.spec.ts` | ✅ |
| Prompt injection can't produce reassurance | `model-behaviour.test.ts` › injection; L07 golden | ✅ fixture/scripted; ⏳ real model |
| Missing authority → inconclusive; research only with current law | golden L02/L05 (late fee), L04/L05 (research), `corpus.test.ts` (REG55 historical) | ✅ |
| False or mismatched citations rejected | `model-behaviour.test.ts` › citation validation | ✅ |
| Missing facts → No clear match listing what's missing | `scope-and-facts.test.ts`; L09 | ✅ |
| Conflicting clauses → inconclusive | L11 golden | ✅ |
| A model candidate alone never becomes a validated conflict | `model-behaviour.test.ts` › AI suggestions; `validation.test.ts` | ✅ |
| Editable letter uses only selected validated conflicts | `letter-retrieval-catalog.test.ts` › landlord letter; `flows.spec.ts` › sample flow | ✅ |
| Clean lease: zero flags with scoped wording | golden L01; `flows.spec.ts` › clean lease | ✅ |
| Ambiguity / out of scope / material OCR correction | L09, L10, L05; `flows.spec.ts`; `latest-ocr.md` | ✅ |
| Displayed law derived from the verified index | `corpus.test.ts` › quotations derived verbatim | ✅ |
| Index matches every official table of contents; provenance hashes | `corpus.test.ts` | ✅ |
| Coverage matrix in sync with index and rules | `corpus.test.ts` › coverage matrix | ✅ |
| Retrieval baseline, cross-references, full-corpus comparator | `letter-retrieval-catalog.test.ts` › retrieval | ✅ |
| Text contrast ≥ 4.5:1 in light and dark | `contrast.test.ts` | ✅ |
| No horizontal scroll at 390 px; keyboard expand; focus to results | `mobile.spec.ts`; `ui-preview.ts` overflow check | ✅ |
| Answer key isolated from the production path | `letter-retrieval-catalog.test.ts` › untrusted lease text and expected outcomes | ✅ |
| Public Worker can never call the model; hosted AI needs verified access for every review | `hosted-ai.test.ts`; Workers runtime checks (DEPLOYMENT.md) | ✅ |
| Shared review quota holds across instances; fails closed without it | `hosted-ai.test.ts` (real SQLite); local D1 SQL check | ✅ code; ⏳ live |
| Cost caps before any call (input ceiling, max_tokens, 1 attempt, no retries, no fallback) | `hosted-ai.test.ts` | ✅ |
| App UI uses the model and shows the expected L02 findings with exact quotes and official citations | `tests/live/l02-smoke.spec.ts` | ✅ rehearsal; ⏳ live (one paid call) |
| A conclusion needs the exact provision its rule relies on (not just the same section) | `grounding-provisions.test.ts` | ✅ |
| Hosted demo review endpoint is invite-only (token + allowlisted email before quota or model) | `invite-only.test.ts` | ✅ code; ⏳ live |
| Only Alberta is supported; other jurisdictions refused at the endpoint | `jurisdictions.test.ts` | ✅ |
| Lease location mismatch must be acknowledged before analysis | `flows.spec.ts` › location mismatch | ✅ |
| Landing preview: select a clause → finding beside the official law; keyboard; reduced motion static | `landing.spec.ts`; `preview.test.ts` | ✅ |
| Paired identity cues: no material differences | `npm run eval:paired` | ✅ fixture; ⏳ model |
| Held-out recall on paraphrases | `golden.test.ts` › recorded fixture gaps (L12 misses pinned, no false alarms) | ⚠️ known gap |
| Sample preview shows every page with a navigator and makes no request; switching samples makes none | `approval.spec.ts` › sample preview (all `/api/` requests recorded: none until "Use this sample") | ✅ |
| Estimate built from the real request path: expected vs maximum, model, pricing date, attempts, Anthropic disclosure | `approval.test.ts` › estimate; `paid-approval.spec.ts` › L02 | ✅ |
| Paid review needs an approval bound to pages, order, text, model and cost settings; missing → 400, stale/tampered/lowered budget → 409; before quota or model | `approval.test.ts` › approval binding; `paid-approval.spec.ts` › tampered | ✅ code; ⏳ hosted (redeploy pending) |
| Double submit starts one analysis; idempotency atomic in D1 | `approval.test.ts` › idempotency (concurrent, real SQLite); `paid-approval.spec.ts` › double click | ✅ |
| Quota reserved only for a validated paid analysis (preview, estimate, cancel, over-limit use none) | `approval.test.ts`; `paid-approval.spec.ts` › over limit | ✅ |
| Over the limit: no silent truncation; fitting selection offered; 10-page selection re-estimated | `long-document.test.ts`; `paid-approval.spec.ts` | ✅ |
| Partial review disclosed in summary, evidence and letter; original page numbers kept | `approval.test.ts` › pages; `approval.spec.ts` › 30-page document; `pdf.spec.ts` › mixed PDF | ✅ |
| Clause depending on an unreviewed clause or schedule: no conclusion, missing part named | `approval.test.ts` › missing cross-references; `long-document.test.ts`; L13 clause 7 | ✅ |
| Canonical vs edited transcript stated before analysis (L05 practice sends only ID and page numbers) | `public.spec.ts` › L05 practice; `approval.spec.ts` | ✅ |
| PDF: per-page states, OCR recovery on device with proofing and confirmation, empty pages explicit | `pdf.spec.ts` | ✅ local; ⏳ pilot (not deployed) |
| Limits shown and enforced before submission (paste pages and characters, PDF, photos) | `pdf.spec.ts` › paste page limit; `PdfInput`/`PhotoInput` limits lines | ✅ |
| Course site refuses custom text at estimate and review; pilot estimate requires verified Access | `deployment.test.ts` | ✅ |
| Fixtures documented: developer-authored, held-out marked, draft key visible | `docs/FIXTURES.md`; `/evaluation` status line | ✅ |
