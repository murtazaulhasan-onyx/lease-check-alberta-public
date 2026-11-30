# Writing held-out test leases (for teammates)

The current held-out leases (L04, L06, L07, L11, L12) were written by the same developer who wrote the fixture patterns, so they aren't independent. Leases written by teammates who haven't read `src/lib/extract/heuristic.ts` make the evaluation meaningful.

## Rules
1. **Synthetic only.** Invent every name, address and amount. Don't copy a real lease, and don't use your own or anyone's personal details.
2. **Don't look at the patterns or prompts** before writing. Write the lease the way a real Alberta landlord might.
3. **Write your expected results first**, using `docs/RULE_CATALOG.md` and the Act, before running anything.
4. Mix in what's hard: paraphrases, clauses that touch two rules, amendments, a schedule reference, an irrelevant clause, one compliant term per rule you include.

## What to send (in a pull request, or to Murtaza)
- `L2x.txt`: the lease text, with clauses numbered `1.`, `2.` …
- `L2x.expected.json`: same shape as an entry in `eval/answer-key.json` (`expectedScope`, `items` with `clause`, `rule`, `label`, `source`, `rationale`), plus `"author": "<initials>"` and `"written": "<date>"`.

The developer adds them to `src/fixtures/leases.ts` with `split: "heldout"` and runs the evaluation without changing patterns, prompts or retrieval. Results are reported as they come out.
