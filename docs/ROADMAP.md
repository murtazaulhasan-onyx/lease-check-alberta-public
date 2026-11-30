# Product roadmap (after the course)

**Status: hypotheses, not plans.** Nothing here is built, priced or offered. Course and pilot data stay synthetic unless separately approved. Checkout, charging users, hosted AI spend and accepting real documents on a hosted service all need the owner's explicit approval first.

## 1. Who might pay, and for what (to validate)
| Segment | Job to be done | Offer to test | How to test (no charging, no real documents) |
|---|---|---|---|
| Individual renters before signing | "Tell me what to ask the landlord before I sign" | One-time report: a reviewed lease, an evidence page and an editable letter | Interviews with 15–20 renters; usability tests on synthetic leases; measure willingness to pay with price-ladder questions (no checkout) |
| Renter-support organizations (legal clinics, CPLEA-type educators, settlement agencies, university housing offices) | "Triage more leases with the same staff" | Annual licence: staff accounts, the organization's own help links, usage reporting | 5–8 discovery calls; one unpaid pilot with synthetic leases; letter of intent as the success signal |
| Property managers who want compliant templates | "Find terms in our template that conflict with the Act" | Template check (one-time or annual) | Out of scope until legal review; conflicts of interest with the renter mission to assess first |

## 2. Unit economics (measured where possible)
- **Model cost per review (measured):** Sonnet 5.5, about **US$0.05** per review at list price. That's 21/22 (pre-fix) conflicts on 12 synthetic leases (benchmark about US$0.60 for 11 reviews), and the L02 smoke test cost about US$0.051. Worst case with current caps: **US$0.104**. Hosting: Cloudflare Workers, Access and D1 within free tiers at course scale.
- **Costs that matter more than tokens (estimates to firm up):**
  - **Legal corpus maintenance:** re-fetch consolidations, re-audit, update rules after amendments. Most expensive ongoing item: needs a qualified reviewer's time.
  - **Qualified legal review:** an initial rule-catalog review, then reviews on each rule change.
  - **Support:** renters asking "what does this mean for me?" are close to legal advice. The support scripts and referral paths need design.
  - **Payment processing:** card processor percentage plus a fixed fee per transaction. This makes very low one-time prices inefficient; confirm current rates before pricing.
  - **Privacy and security:** retention policy, incident response, periodic review; insurance (errors and omissions) to price.
  - **Accessibility and translation,** if serving newcomers.
- **Pricing hypotheses (not validated):** a one-time report in the low tens of dollars; an organization licence priced per year by volume. Test both with interviews before any number is published.

## 3. Launch gates
### Before accepting real leases on any hosted service
1. Qualified legal review of the rule catalog, the coverage claims and the answer key.
2. A privacy and retention policy (what is processed, where, for how long, deletion), plus informed-consent text.
3. Provider terms checked for the actual account: data retention, training, zero-data-retention availability, region.
4. Access and abuse controls: authentication, rate limits that hold across instances, spend caps, monitoring without lease content.
5. Pilot release checklist complete (`docs/PILOT_RELEASE_CHECKLIST.md`), with instructor or ethics approval if any research use.
6. A process for law updates and error correction: watch consolidations; version the corpus and rules; notify affected users; a public changelog.

### Before charging money
All of the above, plus:
- Payment and refund terms.
- Tax handling.
- Terms of service that keep "legal information, not legal advice" clear.
- Complaint handling.
- Errors-and-omissions insurance.
- A support model with escalation to qualified help.

## 4. Sequencing
1. **Course release (Dec. 3):** Alberta, synthetic samples, invite-only course site, verified AI demo. *(In progress.)*
2. **Validation:** interviews and an organization pilot on synthetic leases; teammate-authored held-out leases; legal review quote.
3. **Private pilot with real leases:** only after the gates above and owner and instructor approval.
4. **Second province:** only after `docs/JURISDICTIONS.md` gates pass. Choose by demand evidence, not convenience.
5. **Paid offer:** only after the charging gates.

## 5. Deferred for the course release
Additional provinces; city-specific rules; payments and checkout; accounts; accepting real documents on a hosted service; the full-corpus model comparison (pending until actually run).
