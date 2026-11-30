# Jurisdictions: Alberta now, and how to add a province

**This release supports Alberta only.** The review endpoint refuses any other jurisdiction (HTTP 422, `jurisdiction_unsupported`). Before analysis, the app asks the renter to confirm when a pasted, PDF or photo lease mentions another province or doesn't mention Alberta. The server's scope screen then stops other-province leases or withholds conclusions.

## How it fits together today
| Piece | Alberta | Where |
|---|---|---|
| Registry entry | `AB`, status `supported`; 12 other provinces and territories listed as `unavailable` | `src/lib/jurisdictions.ts` |
| Official sources | RTA + 6 in-force regulations (+ 1 historical), King's Printer HTML with SHA-256 | `corpus/manifest.json`, `corpus/sources/` |
| Provision index | 174 sections, 1,115 provisions | `src/data/corpus.json` (`npm run corpus:build`) |
| Rules | 17 automated checks with `requiredProvisions`, 6 research topics | `src/lib/law/rules.ts` |
| Authority cards (shown law) | Provision IDs; text derived from the index | `src/lib/law/authorities.ts` |
| Scope screen | Commercial, mobile-home, other-province, exempt and subsidized-housing patterns | `src/lib/scope.ts` |
| Coverage matrix | Status for every section | `docs/COVERAGE_MATRIX.md` |
| Benchmark | Synthetic leases L01–L12 and the draft answer key | `src/fixtures/leases.ts`, `eval/answer-key.json` |

**Cities.** Alberta residential tenancy law is provincial. No verified municipal rule changes a review, so the app doesn't ask for a city and never infers coverage from one. A city would be added only if a verified local rule changes a result (it would become a rule with its own source), or to point the renter to a local resource (help links only, no legal effect).

**No province picker yet.** A list where almost every option says "unavailable" would be a confusing first step. The interface states the Alberta scope, and the methodology page explains it. Add a picker once a second province is supported.

## Adding a province (all gates must pass before it is marked `supported`)
1. **Official sources and rights.**
   - Identify the province's residential tenancy statute and every in-force regulation from the official publisher.
   - Record each consolidation date, URL and hash in a new manifest.
   - Confirm and document reproduction terms. If reproduction isn't permitted, link and summarize instead.
2. **Index and audit.** Parse into provisions with stable IDs (e.g. `BC-RTA-s38(1)`). Audit against each official table of contents, and record gaps.
3. **Applicability and exceptions.** Write the scope screen for that province: excluded tenancies, exemptions, special housing types. Verify each against the statute.
4. **Rules.** Write new rule IDs (no reuse of Alberta IDs), each with `requiredProvisions` from the new index, conditions, exceptions and missing-fact handling. Write the expected results before measuring.
5. **Benchmark.**
   - Synthetic leases for that province, including a clean lease, conflicts, paraphrases, out of scope and contradictory terms.
   - Held-out cases written by someone other than the rule author.
   - Measure fixture and model runs separately.
6. **Qualified review.** A lawyer or legal clinic familiar with that province reviews the rules and the answer key.
7. **Interface honesty.**
   - The coverage page shows the new province's matrix.
   - Results never mix provinces.
   - "Searchable law" (indexed context) stays visibly distinct from "provisions the app can assess" (rules).
8. **Then** set `status: "supported"` in `src/lib/jurisdictions.ts`, add the province's version fields, and add the picker.

Code changes are deliberately small: the registry, a per-jurisdiction corpus and rule module, and the scope screen. The cost is in verification, which is why it's gated.
