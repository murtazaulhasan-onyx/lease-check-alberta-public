# Evaluation — FIXTURE MODE (deterministic pattern extraction, no model)

Commit `9f7187b-dirty` · rules-2026-11-20.1 · prompt none (fixture; schema prompt-structured-2026-11-20.2) · corpus-2026-11-20.1 · bm25-units-xref-defs-v3 · fixtures-2026-11-20.2 · split: heldout
Answer key: DRAFT — pending review by the project owner. Not reviewed by a lawyer. (not frozen)
Generated 2026-11-21T05:08:15.518Z

## Retrieval mode: bm25

_BM25 over the verified index (with headings, cross-references and definitions)_

| Metric | Value |
|---|---|
| Correct flags | 9 / 12 expected conflicts (recall 75%) |
| Misses | 3 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 23 / 26 (88%) |
| Retrieval recall (required current authority retrieved) | 96% of 26 |
| Abstentions (expected items measured No clear match) | 3 |
| Worth researching results | 1 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 17 / 54 ms |
| Tokens in / out | n/a / n/a |
| Estimated cost (list price, checked 2026-11-20) | n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 1/4 | 0/3 | 3 | 0 |

### Discrepancies

- L12 clause 3 DEP-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 5 RNT-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: retrieval miss (RTA-s23 not retrieved)

## Retrieval mode: curated_all

_All curated sections (subset of the index, not the full Act)_

| Metric | Value |
|---|---|
| Correct flags | 9 / 12 expected conflicts (recall 75%) |
| Misses | 3 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 23 / 26 (88%) |
| Retrieval recall (required current authority retrieved) | n/a (all sources supplied in this mode) |
| Abstentions (expected items measured No clear match) | 3 |
| Worth researching results | 1 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 2 / 4 ms |
| Tokens in / out | n/a / n/a |
| Estimated cost (list price, checked 2026-11-20) | n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 1/4 | 0/3 | 3 | 0 |

### Discrepancies

- L12 clause 3 DEP-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 5 RNT-001: expected potential_conflict, measured none

## Retrieval mode: full_corpus

_Full verified corpus (RTA and in-force regulations)_

| Metric | Value |
|---|---|
| Correct flags | 9 / 12 expected conflicts (recall 75%) |
| Misses | 3 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 23 / 26 (88%) |
| Retrieval recall (required current authority retrieved) | n/a (all sources supplied in this mode) |
| Abstentions (expected items measured No clear match) | 3 |
| Worth researching results | 1 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 3 / 4 ms |
| Tokens in / out | n/a / n/a |
| Estimated cost (list price, checked 2026-11-20) | n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 1/4 | 0/3 | 3 | 0 |

### Discrepancies

- L12 clause 3 DEP-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 5 RNT-001: expected potential_conflict, measured none

_Small synthetic benchmark. These numbers do not measure real-world legal accuracy._