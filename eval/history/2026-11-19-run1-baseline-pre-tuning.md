# Evaluation — FIXTURE MODE (deterministic, no model)

Commit `ab9d0d4-dirty` · rules-2026-11-19.1 · prompt-2026-11-19.1 · corpus-2026-11-19.1 · bm25-k3-v1 · fixtures-2026-11-19.1 · split: all
Answer key: DRAFT — pending review by the project owner. Not reviewed by a lawyer. (not frozen)
Generated 2026-11-20T02:37:39.706Z

## Retrieval mode: section

| Metric | Value |
|---|---|
| Correct flags | 16 / 19 expected conflicts (recall 84%) |
| Misses | 3 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 48 / 58 (83%) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Elapsed (all leases) | 596 ms |
| Tokens in / out | n/a / n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L01 | complete | in_scope/in_scope | 11/14 | 0/0 | 0 | 0 |
| L02 | complete | in_scope/in_scope | 5/7 | 1/2 | 1 | 0 |
| L03 | complete | in_scope/in_scope | 5/6 | 2/3 | 1 | 0 |
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L05 | complete | in_scope/in_scope | 6/7 | 2/3 | 1 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L08 | complete | in_scope/in_scope | 3/5 | 2/2 | 0 | 0 |
| L09 | complete | uncertain/uncertain | 1/2 | 0/0 | 0 | 0 |
| L10 | out_of_scope | out_of_scope/out_of_scope | 0/0 | 0/0 | 0 | 0 |

### Discrepancies

- L01 clause 3 DEP-001: expected no_issue_found, measured no_clear_match
- L01 clause 4 ENT-002: expected no_issue_found, measured none
- L01 clause 7 END-002: expected no_issue_found, measured none
- L02 clause 3 DEP-001: expected potential_conflict, measured no_clear_match
- L02 clause 5 ENT-002: expected no_issue_found, measured none
- L03 clause 4 ENT-002: expected potential_conflict, measured none
- L05 clause 3 DEP-001: expected potential_conflict, measured no_clear_match
- L08 clause Addendum A DEP-001: expected no_issue_found, measured no_clear_match
- L08 clause 6 LEAD-INCENTIVE: expected no_clear_match, measured none
- L09 clause 3 UNASSESSED: expected no_clear_match, measured none

## Retrieval mode: full_act

| Metric | Value |
|---|---|
| Correct flags | 18 / 19 expected conflicts (recall 95%) |
| Misses | 1 |
| False alarms | 0 (precision 100%) |
| Citation accuracy | 100% |
| Clause-level agreement | 52 / 58 (90%) |
| Scope agreement | 100% |
| Failed runs | 0 |
| Elapsed (all leases) | 108 ms |
| Tokens in / out | n/a / n/a |

| Lease | Status | Scope (exp/meas) | Agreement | Flags | Misses | False alarms |
|---|---|---|---|---|---|---|
| L01 | complete | in_scope/in_scope | 12/14 | 0/0 | 0 | 0 |
| L02 | complete | in_scope/in_scope | 6/7 | 2/2 | 0 | 0 |
| L03 | complete | in_scope/in_scope | 5/6 | 2/3 | 1 | 0 |
| L04 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L05 | complete | in_scope/in_scope | 7/7 | 3/3 | 0 | 0 |
| L06 | complete | in_scope/in_scope | 6/6 | 3/3 | 0 | 0 |
| L07 | complete | in_scope/in_scope | 5/5 | 3/3 | 0 | 0 |
| L08 | complete | in_scope/in_scope | 4/5 | 2/2 | 0 | 0 |
| L09 | complete | uncertain/uncertain | 1/2 | 0/0 | 0 | 0 |
| L10 | out_of_scope | out_of_scope/out_of_scope | 0/0 | 0/0 | 0 | 0 |

### Discrepancies

- L01 clause 4 ENT-002: expected no_issue_found, measured none
- L01 clause 7 END-002: expected no_issue_found, measured none
- L02 clause 5 ENT-002: expected no_issue_found, measured none
- L03 clause 4 ENT-002: expected potential_conflict, measured none
- L08 clause 6 LEAD-INCENTIVE: expected no_clear_match, measured none
- L09 clause 3 UNASSESSED: expected no_clear_match, measured none

_Small synthetic benchmark. These numbers do not measure real-world legal accuracy._