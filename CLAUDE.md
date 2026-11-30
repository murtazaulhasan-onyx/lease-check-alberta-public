# Repository instructions (for coding agents and contributors)

Lease Check for Alberta Renters: legal information about Alberta residential leases. Next.js 16 on Cloudflare Workers (OpenNext).

## Non-negotiables
- **Labels:** only deterministic rules in `src/lib/law/rules.ts` may produce *Potential conflict* or *No issue found in this check*. A model output alone must never become a validated result.
- **Law on screen:** legal text shown to users or sent to a model comes only from the verified index (`src/data/corpus.json`), never typed by hand. Authority cards list provision IDs; `npm run corpus:build` regenerates `excerpts.generated.ts`.
- **Wording:** never imply a lease is safe or legal to sign; keep the scoped zero-flag sentence. No green "approval" styling.
- **Deployment boundary:** public refuses custom text; pilot needs verified Access plus consent; local never runs on Workers. Don't add overrides.
- **Privacy:** never log, store or send lease text, photos, prompts or provider responses anywhere except the configured provider call. Keep Worker observability off.
- **Evidence:** never present fixture output as a model run. Never edit expected results to match measurements; record discrepancies. Held-out leases (`split: "heldout"`) must not be used for tuning.
- **Ask the owner first** before: real model calls on hosted environments, real documents anywhere hosted, spend, production secrets, repository visibility or licence changes, or the submission tag.
- **Never commit** real documents, credentials, `.env*` (except examples), or course materials.

## Commands
`npm test` (unit; Windows-safe wrapper) · `npm run test:e2e` (after `npm run build`) · `npm run lint` · `npm run typecheck` · `npm run eval` · `npm run eval:ocr` · `npm run eval:paired` · `npm run corpus:build` · `npm run coverage:build` · `npx opennextjs-cloudflare build`

## When you change…
- **Rules or authority cards:** bump `RULESET_VERSION`, run `npm run corpus:build`, `npm run coverage:build`, `npm run docs:rules`, `npm run eval`.
- **Prompts:** bump the prompt version in `src/lib/providers/`; compare with the baseline on the same inputs.
- **Corpus sources:** `npm run corpus:fetch`, review the diff, bump `corpusVersion` in `corpus/manifest.json`.
- **UI:** run e2e and check 390 px and dark mode with `scripts/ui-preview.ts`.

Before committing: lint, typecheck, unit tests, and a scan of the staged diff for secrets and personal data.
