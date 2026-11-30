# Evaluation — FIXTURE MODE (deterministic pattern extraction, no model)

Commit `909e5ba-dirty` · rules-2026-11-20.1 · prompt none (fixture; schema prompt-structured-2026-11-21.1) · corpus-2026-11-20.1 · bm25-units-xref-defs-siblings-v4 · fixtures-2026-11-21.1 · split: all
Answer key: DRAFT — pending review by the project owner. Not reviewed by a lawyer. (not frozen)
Generated 2026-11-21T21:42:25.727Z

## Retrieval mode: bm25

_BM25 over the verified index (with headings, cross-references and definitions)_

| Metric | Value |
|---|---|
| Correct flags | 23 / 27 expected conflicts (recall 85%) |
| Misses | 4 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 73 / 81 (90%) |
| Retrieval recall (required current authority retrieved) | 93% of 73 |
| Abstentions (expected items measured No clear match) | 16 |
| Worth researching results | 3 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 18 / 87 ms |
| Tokens in / out | n/a / n/a |
| Estimated cost (list price incl. cache, checked 2026-11-20) | n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L01 | complete | in_scope/in_scope | 14/14 | 0/0 | 0 | 0 |
| L02 | complete | in_scope/in_scope | 7/7 | 2/2 | 0 | 0 |
| L03 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L05 | complete | in_scope/in_scope | 7/7 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L08 | complete | in_scope/in_scope | 5/5 | 2/2 | 0 | 0 |
| L09 | complete | uncertain/uncertain | 2/2 | 0/0 | 0 | 0 |
| L10 | out_of_scope | out_of_scope/out_of_scope | 0/0 | 0/0 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 1/4 | 0/3 | 3 | 0 |
| L13 | complete | in_scope/in_scope | 9/14 | 4/5 | 1 | 0 |

### Discrepancies

- L12 clause 3 DEP-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 5 RNT-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: retrieval miss (RTA-s23(4)(a) not retrieved)
- L13 clause 6 DEP-001: expected no_issue_found, measured no_clear_match
- L13 clause 6 DEP-002: expected potential_conflict, measured none
- L13 clause 6 DEP-003: expected no_issue_found, measured none
- L13 clause 6 DEP-005: expected no_issue_found, measured no_clear_match
- L13 clause 17 END-001: expected no_issue_found, measured no_clear_match
- L13 clause 6 DEP-001: retrieval miss (RTA-s43(1) not retrieved)
- L13 clause 6 DEP-002: retrieval miss (RTA-s43(2) not retrieved)
- L13 clause 6 DEP-005: retrieval miss (RTA-s45(1) not retrieved)
- L13 clause 17 END-001: retrieval miss (RTA-s15 not retrieved)

## Retrieval mode: curated_all

_All curated sections (subset of the index, not the full Act)_

| Metric | Value |
|---|---|
| Correct flags | 23 / 27 expected conflicts (recall 85%) |
| Misses | 4 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 75 / 81 (93%) |
| Retrieval recall (required current authority retrieved) | n/a (all sources supplied in this mode) |
| Abstentions (expected items measured No clear match) | 14 |
| Worth researching results | 3 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 2 / 5 ms |
| Tokens in / out | n/a / n/a |
| Estimated cost (list price incl. cache, checked 2026-11-20) | n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L01 | complete | in_scope/in_scope | 14/14 | 0/0 | 0 | 0 |
| L02 | complete | in_scope/in_scope | 7/7 | 2/2 | 0 | 0 |
| L03 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L05 | complete | in_scope/in_scope | 7/7 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L08 | complete | in_scope/in_scope | 5/5 | 2/2 | 0 | 0 |
| L09 | complete | uncertain/uncertain | 2/2 | 0/0 | 0 | 0 |
| L10 | out_of_scope | out_of_scope/out_of_scope | 0/0 | 0/0 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 1/4 | 0/3 | 3 | 0 |
| L13 | complete | in_scope/in_scope | 11/14 | 4/5 | 1 | 0 |

### Discrepancies

- L12 clause 3 DEP-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 5 RNT-001: expected potential_conflict, measured none
- L13 clause 6 DEP-001: expected no_issue_found, measured no_clear_match
- L13 clause 6 DEP-002: expected potential_conflict, measured none
- L13 clause 6 DEP-003: expected no_issue_found, measured none

## Retrieval mode: full_corpus

_Full verified corpus (RTA and in-force regulations)_

| Metric | Value |
|---|---|
| Correct flags | 23 / 27 expected conflicts (recall 85%) |
| Misses | 4 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 75 / 81 (93%) |
| Retrieval recall (required current authority retrieved) | n/a (all sources supplied in this mode) |
| Abstentions (expected items measured No clear match) | 14 |
| Worth researching results | 3 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 3 / 7 ms |
| Tokens in / out | n/a / n/a |
| Estimated cost (list price incl. cache, checked 2026-11-20) | n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L01 | complete | in_scope/in_scope | 14/14 | 0/0 | 0 | 0 |
| L02 | complete | in_scope/in_scope | 7/7 | 2/2 | 0 | 0 |
| L03 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L05 | complete | in_scope/in_scope | 7/7 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L08 | complete | in_scope/in_scope | 5/5 | 2/2 | 0 | 0 |
| L09 | complete | uncertain/uncertain | 2/2 | 0/0 | 0 | 0 |
| L10 | out_of_scope | out_of_scope/out_of_scope | 0/0 | 0/0 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 1/4 | 0/3 | 3 | 0 |
| L13 | complete | in_scope/in_scope | 11/14 | 4/5 | 1 | 0 |

### Discrepancies

- L12 clause 3 DEP-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 5 RNT-001: expected potential_conflict, measured none
- L13 clause 6 DEP-001: expected no_issue_found, measured no_clear_match
- L13 clause 6 DEP-002: expected potential_conflict, measured none
- L13 clause 6 DEP-003: expected no_issue_found, measured none

_Small synthetic benchmark. These numbers do not measure real-world legal accuracy._