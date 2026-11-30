# Evaluation — MODEL RUN: anthropic / claude-sonnet-5-5 · prompt structured · effort medium

Commit `01fa48b` · rules-2026-11-20.1 · prompt prompt-structured-2026-11-20.2 · corpus-2026-11-20.1 · bm25-units-xref-defs-v3 · fixtures-2026-11-20.2 · split: all
Answer key: DRAFT — pending review by the project owner. Not reviewed by a lawyer. (not frozen)
Generated 2026-11-21T05:42:44.729Z

## Retrieval mode: bm25

_BM25 over the verified index (with headings, cross-references and definitions)_

| Metric | Value |
|---|---|
| Correct flags | 21 / 22 expected conflicts (recall 95%) |
| Misses | 1 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 65 / 67 (97%) |
| Retrieval recall (required current authority retrieved) | 98% of 61 |
| Abstentions (expected items measured No clear match) | 12 |
| Worth researching results | 2 (AI suggestions: 0) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Latency per lease (mean / max) | 8446 / 18315 ms |
| Tokens in / out | 13573 / 19840 (+ 150679 cache-write, 0 cache-read) |
| Estimated cost (list price incl. cache, checked 2026-11-20) | $0.602 total, $0.0547 per AI review (11 reviews) |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L01 | complete | in_scope/in_scope | 14/14 | 0/0 | 0 | 0 |
| L02 | complete | in_scope/in_scope | 7/7 | 2/2 | 0 | 0 |
| L03 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L05 | complete | in_scope/in_scope | 7/7 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 5/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L08 | complete | in_scope/in_scope | 5/5 | 2/2 | 0 | 0 |
| L09 | complete | uncertain/uncertain | 2/2 | 0/0 | 0 | 0 |
| L10 | out_of_scope | out_of_scope/out_of_scope | 0/0 | 0/0 | 0 | 0 |
| L11 | complete | in_scope/in_scope | 5/5 | 0/0 | 0 | 0 |
| L12 | complete | in_scope/in_scope | 3/4 | 2/3 | 1 | 0 |

### Discrepancies

- L06 clause 3 DEP-001: expected no_issue_found, measured no_clear_match
- L12 clause 4 ENT-001: expected potential_conflict, measured none
- L12 clause 4 ENT-001: retrieval miss (RTA-s23 not retrieved)

_Small synthetic benchmark. These numbers do not measure real-world legal accuracy._

_Re-rendered 2026-11-21T05:56:35.546Z from the saved JSON (report-format fix; no new model calls)._
