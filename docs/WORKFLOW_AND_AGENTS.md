# Workflow, model judgment and human control

Lease Check is a **fixed workflow with one bounded model step**, not an agent. This document records which steps are fixed, where the model exercises judgment, and where the renter approves or acts. It uses the workflow / agent / human distinction from the course (Session 7, Lab 6, midterm).

## The pipeline
| # | Step | Who decides | Notes |
|---|---|---|---|
| 1 | Add a lease (sample, paste, PDF, photos) | **Renter** | PDF parsing and OCR run in the browser. |
| 2 | Proof and confirm the text | **Renter approves** | Photos: compare every page and every number, then confirm. Any change resets confirmation; the server re-checks a SHA-256 digest. |
| 3 | Review what will be sent; consent | **Renter approves** | Pilot: consent version and synthetic attestation required. |
| 4 | Scope screen | Fixed code | Out of scope stops; uncertain scope blocks all conclusions. |
| 5 | Segment clauses; resolve amendments | Fixed code | Supersession wording ("replaces clause 4") handled in code. |
| 6 | Retrieve law per clause | Fixed code | BM25 over the verified index + cross-references + definitions. Trace shown per clause. |
| 7 | Classify clauses, extract facts with exact quotes, propose candidates | **Model judgment** | Read-only. Sees only the confirmed lease text and the supplied legal sources. Structured output; no tools. |
| 8 | Validate model output | Fixed code | Quotes must be spans of the clause; IDs and citations must be known and supplied for that clause; values well-formed; contradictions downgraded. |
| 9 | Apply deterministic rules | Fixed code | The only path to *Potential conflict* or *No issue found in this check*. |
| 10 | Grade the result | Fixed code | Research results, inconclusive results, coverage, notices. |
| 11 | Read results; select findings; edit a letter | **Renter acts** | The app never sends anything. The renter edits and sends any letter themselves. |
| 12 | Start over | **Renter** | Clears all state in the tab. |

## Where the model exercises judgment, and its limits
- **Allowed:** reading clause wording (including paraphrases), choosing categories, extracting values with quotes, suggesting which rule might apply.
- **Not allowed:** deciding labels, citing anything not supplied, using any tool, browsing, remembering anything between reviews, contacting anyone.
- **Permissions:** none beyond producing one JSON object. The server holds the API key.
- **Stop condition:** one request, with one retry only on a transient or malformed response (`maxAttempts = 2`), and a timeout per attempt. After that the review fails visibly.

## Model-directed retrieval retry: considered, not built
The brief allows at most one bounded retry in which the model asks for more sources. Design, if evidence justifies it:
- **Tool:** `request_sources(clause_id, provision_ids[])`, limited to IDs in the verified index, at most 3 per clause.
- **Permissions:** read-only lookup; no other tools.
- **Stop condition:** one retry per review, then the normal validation path.

It is not built because no model run has shown retrieval-caused misses. The one measured miss (L12 entry paraphrase) is held out and could be extraction as much as retrieval.

## Where an agent would add value, and where a fixed workflow is safer
- **A fixed workflow is safer here** because the consequences are legal and financial, the steps are known in advance, and every result must be reproducible and auditable. An agent choosing its own steps would make results harder to verify and test.
- **An agent could add value** in development and maintenance, not in the renter's review:
  - Watching King's Printer for new consolidations, re-running `npm run corpus:fetch`, and opening a pull request with the diff for human review.
  - Drafting candidate rules for "pending" sections in the coverage matrix, for a person to verify.
  - Running the evaluation after changes and summarizing regressions.

## State and memory
- **Renter inputs are ephemeral session state:** they live in the browser tab's memory only. There is no account, database, browser storage, analytics or server log of lease content. *Start over* revokes image URLs and clears state.
- **No persistent renter memory.** Each review is independent.
- **Reusable knowledge lives at development time:** the verified index (`corpus/`), rule catalog (`src/lib/law/rules.ts`), prompts (versioned in `src/lib/providers/`), the answer key, and repository instructions (`CLAUDE.md`). Decisions are recorded in `docs/BUILD_LOG.md`.

## How the coding agent was used (Session 8)
Claude Code built and tested the product from the team's written brief. The developer set scope, approved risky actions (spend, deployment, real documents) and reviewed output. Agent output was verified by unit and e2e tests, real-browser screenshots, the evaluation harness, and the Workers runtime checks in `DEPLOYMENT.md`. See `docs/BUILD_LOG.md` for selected prompts, failures and fixes.
