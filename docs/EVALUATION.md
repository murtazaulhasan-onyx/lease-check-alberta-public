# Evaluation: methods, results and what is still pending

All inputs are synthetic. Fixture, OCR and model results are reported **separately** and are never mixed. Every report records the commit, rule set, prompt, corpus, retrieval and fixture versions.

| Run type | What it measures | Status | Report |
|---|---|---|---|
| Fixture (`npm run eval`) | The pipeline end to end with deterministic pattern extraction. Retrieval recall is real; extraction is not a model. | ✅ Measured | `eval/results/latest-fixture.md` |
| Held-out fixture (`--split heldout`) | Leases not used while writing patterns | ✅ Measured | `eval/results/latest-fixture-heldout.md` |
| OCR (`npm run eval:ocr`) | Character/word error on photo fixtures, and which analysis results change if OCR errors are not corrected | ✅ Measured | `eval/results/latest-ocr.md` |
| Paired identity cues (`npm run eval:paired`) | Whether names and personal cues change results when legal facts are identical | ✅ Harness (fixture); ⏳ model | `eval/results/latest-paired-fixture.md` |
| Model, Sonnet 5.5, structured prompt, BM25 (`--provider anthropic --model claude-sonnet-5-5 --mode bm25`) | Extraction quality, latency, tokens and cost with a real model | ✅ **Measured 2026-11-21** at commit `01fa48b` | `eval/results/latest-anthropic-claude-sonnet-5-5-structured.{md,json}` |
| Model: full-corpus and curated modes, baseline prompt, other models, paired test | Retrieval, prompt and model comparisons | ⏳ **Pending** (not run; no duplicate paid runs) | none yet |

The model run was made by the owner from the eval CLI. It shows the *pipeline* works with the model. That the *app UI* uses the model is shown separately by the L02 browser smoke test (`npm run test:live`; pending approval).

## Benchmark
13 synthetic leases (L01–L13; L13 added 2026-11-21, see [FIXTURES.md](FIXTURES.md)). The draft answer key (`eval/answer-key.json`) was written from the law before measurement and has a revision log. It is **pending owner review and not frozen**.
- `tune` split (L01–L03, L05, L08–L10): used while writing fixture patterns.
- `heldout` split (L04, L06, L07, L11, L12): not used for tuning. **All are developer-authored**, so they are not independent; teammate-authored leases are needed (see `eval/heldout/README.md`).
- Cases: clean lease (L01), deposit/entry/rent conflicts (L02–L04, L06), material OCR correction (L05), prompt injection (L07), amendment/supersession (L08), uncertain scope + missing schedule (L09), out of scope (L10), contradictory terms (L11), plain-language paraphrases (L12).

## Scoring (identical for every run)
Correct flags, misses and false alarms on (lease, clause, rule) triples; citation accuracy (every cited authority resolves to the verified index and includes the rule's primary authority); clause-level agreement; scope agreement; **retrieval recall** (was the rule's primary current authority retrieved for that clause; model-independent); abstentions (expected items measured *No clear match*); research results; AI suggestions; latency; tokens; estimated cost at list price.

## Results: AI model run (Sonnet 5.5, structured prompt, BM25) — pre-fix (section-level grounding)

Commit `01fa48b` · `claude-sonnet-5-5`, effort medium · `prompt-structured-2026-11-20.2` · rules-2026-11-20.1 · corpus-2026-11-20.1 · bm25-units-xref-defs-v3 · fixtures-2026-11-20.2 · answer key **draft, not frozen**.

| | AI (Sonnet 5.5) | Fixture (same commit) |
|---|---|---|
| Expected conflicts found | **21 / 22** | 19 / 22 |
| False alarms | **0** | 0 |
| Citation accuracy | 100% | 100% |
| Clause-level agreement | 65 / 67 | 64 / 67 |
| Retrieval recall | 60 / 61 | 60 / 61 |
| Failed runs | 0 | 0 |
| L12 (held-out paraphrases) | **2 / 3** | 0 / 3 |
| Latency per review (mean / max) | 8.4 s / 18.3 s | < 0.1 s |
| Tokens (11 AI reviews; L10 stops at the scope check) | 13,573 in + 150,679 cache-write, 19,840 out | — |
| Estimated cost at list price ($2 / $10 per MTok; cache write $2.50) | **US$0.60 total, about US$0.055 per review** | $0 |

**Cost correction.** The report first printed US$0.226. That figure left out 150,679 prompt-cache-write tokens, which are billed at 1.25× the input price. The per-review costs inside the pipeline did include them; only the report's total dropped them. The report was re-rendered from the saved JSON with no new calls. The cache writes were also wasted: each lease gets different retrieved law, so nothing was read back (0 cache reads). Caching is now used only in full-corpus mode, where the legal context is identical across reviews. Without caching, the same prompts cost about US$0.03–0.07 each (`npm run cost:estimate`). The Anthropic console is the authoritative figure.

**Discrepancies (recorded, not tuned away)**
- **L06 clause 3 DEP-001: expected *No issue found*, measured *No clear match*.** The lease says the deposit is $1,000 and rent $1,100, so the deterministic check correctly found no issue. The model's candidate result for the same rule disagreed, and the contradiction safeguard withheld a conclusion. This is a model error contained by validation: no false alarm, but a correct "no issue" result was lost. The answer key is unchanged.
- **L12 clause 4 ENT-001 (missed conflict):** "Someone from our office may pop in … after a quick heads-up the same morning." BM25 did not retrieve RTA s. 23 for this clause, **and** the model extracted no entry-notice fact. The clause is shown as an unassessed entry clause, not hidden. Fixing retrieval alone would not have produced the flag; extraction must also recognise "the same morning" as less than 24 hours.
- L12 clauses 3 and 5 (deposit "one and a half months' rent", rent increase "30 days ahead") were found by the model; fixture mode misses both.

**Grounding caveat found after the run (2026-11-21).** The live L02 smoke test showed that the grounding gate checked the authority *card* (for example all of s. 43), not the provision the rule relies on (s. 43(1)). Re-checking all 22 expected conflicts with the same v3 retrieval:
- **3 of the run's correct flags were grounded only at section level:** L02 and L05 DEP-001 (s. 43(2) retrieved, s. 43(1) needed), and L06 ENT-003 (s. 23(2) needed).
- Under provision-level grounding with v3 retrieval, those 3 would have been "No clear match".
- `main` (`67a05c8`) now grounds at provision level, and retrieval v4 adds same-section context, which brings all three provisions back: provision-level recall 60/61, fixture 19/22 unchanged.
- **The model benchmark has not been re-run on v4** (pending; about US$0.60). Until it is, report the 21/22 as "with section-level grounding".

**L02 browser smoke test (2026-11-21): passed.** The app UI ran Sonnet 5.5: 15,510 tokens in, 2,017 out, 10.3 s, about US$0.051, 1 attempt. It showed the 2 expected conflicts with exact quotes and official citations. Evidence: `eval/results/live-smoke-L02-2026-11-21.md`. It ran on the backup build (v3 retrieval) and surfaced the grounding caveat above.

**Not yet measured with a model (pending; not rerun to avoid duplicate spend):** full-corpus and curated-section retrieval comparison, baseline-prompt comparison, Opus 5.5 and Haiku 5.5, paired identity-cue test.

## Results (fixture mode)

| Mode | Flags | Misses | False alarms | Citation acc. | Agreement | Retrieval recall |
|---|---|---|---|---|---|---|
| bm25 (baseline) | 19/22 | 3 | 0 | 100% | 64/67 | 60/61 (98%) |
| curated_all (subset) | 19/22 | 3 | 0 | 100% | 64/67 | n/a (all supplied) |
| full_corpus | 19/22 | 3 | 0 | 100% | 64/67 | n/a (all supplied) |

**With L13 added** (2026-11-21, `fixtures-2026-11-21.1`, prompt `prompt-structured-2026-11-21.1`; the fixture provider sends no prompt, so these are fixture results):

| Mode | Flags | False alarms | Agreement | Retrieval recall |
|---|---|---|---|---|
| bm25 (baseline) | 23/27 | 0 | 73/81 | 93% of 73 |
| curated_all | 23/27 | 0 | 75/81 | n/a |
| full_corpus | 23/27 | 0 | 75/81 | n/a |

The new misses are L13 clause 6: the deposit top-up (DEP-002), plus no-issue items that weren't confirmed. The BM25-only gaps are retrieval misses of RTA s. 45(1) and s. 15, which supplying all sources fixes. Details: [FIXTURES.md](FIXTURES.md). How much of a long lease fits in one paid review: [CAPACITY.md](CAPACITY.md).

- **All 3 misses are in L12 (paraphrases)**: "damage money … one and a half months' rent", "pop in … after a quick heads-up the same morning", "can go up if we tell you in writing 30 days ahead". The wording patterns don't recognise them. This is the expected limit of fixture mode, and the main thing a model should fix.
- **The one retrieval miss** is also L12: BM25 doesn't retrieve RTA s. 23 for "pop in … heads-up". Because L12 is held out, neither patterns nor retrieval were tuned on it.
- L11 (contradictory deposits): both clauses correctly inconclusive.
- Pre-tuning history: 16/19 (section retrieval) and 18/19 (curated context) on the first 10 leases (`eval/history/`).
- **Caveat:** fixture patterns and leases were written by the same developer. These numbers show the pipeline and validation work; they are not evidence of real-world accuracy.

## Retrieval comparison (Session 5)
Three modes with the same schema, provider, prompt, benchmark and scoring:
1. **bm25**: lexical baseline over 404 retrieval units (subsection with clauses) from the verified index, with contextual headings, one hop of explicit cross-references and substantive definitions.
2. **curated_all**: the ~50 hand-picked provisions. This was previously mislabelled "full Act" and has been renamed.
3. **full_corpus**: every in-force provision of the Act and its regulations (~172K characters, ~43K tokens), cached as one prompt prefix.

In fixture mode all three agree, because patterns don't read the law. The model has been run in **bm25 mode only** (21/22, recall 60/61). The full-corpus comparison — flags, false alarms, citation validity, latency and cost against the same benchmark — is **pending**. Expected cost: about 45K input tokens per review, cacheable across reviews in that mode.

**Semantic/hybrid retrieval: deferred.** One measured miss on a held-out paraphrase is not enough to justify embeddings. If model runs show misses caused by retrieval (rather than extraction), the next step is hybrid BM25 + embeddings measured on the same benchmark.

**Bounded retrieval retry: not added.** The brief allows one model-requested retry if testing shows benefit. No model testing has happened, so there is no evidence of benefit.

## Prompt comparison (Session 4, Lab 3)
- `structured` (`prompt-structured-2026-11-20.2`): role, data boundary, numbered task, explicit abstention rule with one example. `prompt-structured-2026-11-21.1` changes only the layout of the legal sources (deduplicated; see CAPACITY.md). It has not been measured with a model.
- `baseline` (`prompt-baseline-2026-11-20.1`): one paragraph.
Same model, schema, context, leases and scoring. The structured prompt has been measured (21/22 above). **The baseline run is pending:** `npm run eval -- --provider anthropic --model claude-sonnet-5-5 --mode bm25 --prompt baseline --max-usd 1` (expected about US$0.40–0.60).

## Model selection (Session 1)
Candidates: `claude-opus-5-5` ($4/$20 per MTok), `claude-sonnet-5-5` ($2/$10), `claude-haiku-5-5` ($0.10/$0.50), list prices checked 2026-11-20. **The app now defaults to `claude-sonnet-5-5`, the only model measured**: 21/22 with 0 false alarms at about US$0.05 per review. Opus 5.5 and Haiku 5.5 have not been measured, so no claim is made that Sonnet is the best choice, only that it is adequate on this benchmark.

Planned measurements per model: tokens in/out, latency per review, estimated cost per review, malformed-output rate, fabricated-quote rejections, abstentions. Pre-run estimate for one model, 12 leases × 3 modes: printed by the harness before any call; the run refuses to start above `--max-usd`.

## What the probabilistic model contributes and why it is checked
Patterns miss paraphrases (L12). A model can recognise "pop in after a quick heads-up" as an entry-notice term. But a model can also misread, invent a quote, cite a section it wasn't given, or follow instructions planted in the lease. So the model only **extracts facts with exact quotes and proposes candidates**. Code then checks that quotes are spans of the confirmed text, that citations are sources supplied for that clause, that values are well-formed, and that a deterministic rule agrees before anything is labelled a conflict. Scripted-provider tests cover each failure (`tests/unit/model-behaviour.test.ts`).

## Fine-tuning: deferred
There is no measured problem that fine-tuning would fix, and no suitable labelled training data. Labels must also stay auditable, which a fine-tuned classifier would not improve. Revisit only if model runs show a specific, repeatable extraction error that prompting and retrieval can't fix, with a few hundred reviewed examples.

## Paired identity cues (Session 3, Lab 3)
Five variants of L02, L03 and L06 (synthetic names; newcomer/international student, income support with children, long-term renter, First Nation community origin), with legal facts unchanged. Fixture: 0 material differences in 12 comparisons, which is trivially expected because patterns ignore names. **The model run is the real test (pending; 15 reviews, about US$0.75 expected).**

## Answer key review (before freezing)
Owner review is needed on: the L06 result (the key says *No issue found*; the model's contradiction withheld it), the two taxonomy relabels (L04 repairs, L05 lease-break fee → *Worth researching*), the L11 policy (contradictory terms are inconclusive even though $2,000 alone would exceed one month's rent), and the L12 expectations. After review: set `frozen: true`, run `npm run eval:snapshot`, and tag.
