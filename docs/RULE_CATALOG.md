# Rule catalog (generated)

Rule set `rules-2026-11-20.1` · corpus `corpus-2026-11-20.1` · generated from `src/lib/law/` by `npm run docs:rules`. Do not edit by hand.

**Review status: PENDING owner review. Not reviewed by a lawyer.** Tick each box after checking the rule against the linked official text.

## Automated rules

### DEP-001: Security deposit no more than one month's rent

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 43(1): the security deposit must not be greater than one month's rent.
- **Applies when:** The lease states a security deposit amount and a monthly rent.
- **Trigger facts:** security_deposit · **Required facts:** security_deposit, monthly_rent
- **Exceptions:** none recorded
- **Missing facts:** If rent is not monthly or the rent amount is missing, return No clear match.
- **Authorities:** RTA s. 43 (`RTA-s43`); Security Deposits (LandlordAndTenant.org, CPLEA) (`CPLEA-deposits`) · primary `RTA-s43`
- **Tests:** golden:L01, golden:L02, golden:L03, unit:DEP-001

### DEP-002: No required increase to the security deposit

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 43(2): a landlord must not require a tenant to pay an increase in a security deposit.
- **Applies when:** A clause requires the tenant to pay more toward the security deposit after it is first paid.
- **Trigger facts:** deposit_increase_required · **Required facts:** deposit_increase_required
- **Exceptions:** A new, separate tenancy agreement is outside this check.
- **Missing facts:** Only evaluated when a clause addresses deposit top-ups.
- **Authorities:** RTA s. 43 (`RTA-s43`) · primary `RTA-s43`
- **Tests:** golden:L04, unit:DEP-002

### DEP-003: Deposit returned (or accounted for) within 10 days

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 46(2): within 10 days after the tenant gives up possession, the landlord must return the deposit or the balance with a statement of account (or an estimate, with a final statement within 30 days).
- **Applies when:** A clause states when the deposit (or a statement of deductions) will be returned after move-out.
- **Trigger facts:** deposit_return_days · **Required facts:** deposit_return_days
- **Exceptions:** A final statement may follow within 30 days when an estimated statement and balance were delivered within 10 days.
- **Missing facts:** Only evaluated when a timeline is stated.
- **Authorities:** RTA s. 46 (`RTA-s46`); Security Deposits (LandlordAndTenant.org, CPLEA) (`CPLEA-deposits`) · primary `RTA-s46`
- **Tests:** golden:L01, golden:L05, unit:DEP-003

### DEP-004: No deductions for normal wear and tear

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 46(5): no deduction may be made from a security deposit for normal wear and tear.
- **Applies when:** A clause says what can be deducted from the deposit, including wear and tear.
- **Trigger facts:** deposit_wear_and_tear_deduction · **Required facts:** deposit_wear_and_tear_deduction
- **Exceptions:** Deductions for damage beyond normal wear and tear are allowed if inspection reports were completed (s. 46(6)).
- **Missing facts:** Only evaluated when a clause addresses wear and tear.
- **Authorities:** RTA s. 46 (`RTA-s46`) · primary `RTA-s46`
- **Tests:** golden:L05, unit:DEP-004

### DEP-005: Interest paid on the security deposit

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 45(1): the landlord must pay interest on the deposit at the prescribed rate (annually, or at the end of the tenancy if agreed in writing under s. 45(2)).
- **Applies when:** A clause addresses whether interest is paid on the deposit.
- **Trigger facts:** deposit_interest_waived · **Required facts:** deposit_interest_waived
- **Exceptions:** s. 45(2): written agreement to pay interest at the end of the tenancy, compounded annually.
- **Missing facts:** Only evaluated when a clause addresses deposit interest.
- **Authorities:** RTA s. 45 (`RTA-s45`); Alta Reg 190/2004 s. 2 (`REG190-s2`) · primary `RTA-s45`
- **Tests:** golden:L02, unit:DEP-005

### DEP-006: Security deposit is not non-refundable

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 46(2), (5): the deposit must be returned, less only permitted deductions, within 10 days.
- **Applies when:** A clause describes the security deposit (not a separate fee) as non-refundable or forfeited in full.
- **Trigger facts:** deposit_nonrefundable · **Required facts:** deposit_nonrefundable
- **Exceptions:** Separate non-refundable fees are not security deposits and are not assessed by this rule.
- **Missing facts:** Only evaluated when a clause addresses refundability of the deposit.
- **Authorities:** RTA s. 46 (`RTA-s46`) · primary `RTA-s46`
- **Tests:** golden:L04, unit:DEP-006

### ENT-001: At least 24 hours' written notice before entry

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 23(4)(a): written notice must be served at least 24 hours before entry made without the tenant's consent.
- **Applies when:** A clause states a notice period for non-emergency landlord entry.
- **Trigger facts:** entry_notice_hours · **Required facts:** entry_notice_hours
- **Exceptions:** Entry with the tenant's consent (s. 23(1)) or in an emergency / abandonment (s. 23(2)).
- **Missing facts:** Only evaluated when a notice period is stated.
- **Authorities:** RTA s. 23 (`RTA-s23`) · primary `RTA-s23`
- **Tests:** golden:L01, golden:L03, golden:L06, unit:ENT-001

### ENT-002: Entry only between 8 a.m. and 8 p.m.

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 23(4)(c): entry on notice must be between 8 a.m. and 8 p.m.
- **Applies when:** A clause states the hours when noticed entry may happen.
- **Trigger facts:** entry_window · **Required facts:** entry_window
- **Exceptions:** Entry with consent or in an emergency.
- **Missing facts:** Only evaluated when entry hours are stated.
- **Authorities:** RTA s. 23 (`RTA-s23`) · primary `RTA-s23`
- **Tests:** golden:L03, unit:ENT-002

### ENT-003: Entry without notice limited to emergencies or abandonment

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 23(1)–(2): without consent, entry without notice is allowed only for an emergency or reasonable belief of abandonment.
- **Applies when:** A clause allows entry without notice or consent.
- **Trigger facts:** entry_without_notice_any_reason · **Required facts:** entry_without_notice_any_reason
- **Exceptions:** Tenant consent at the time of entry.
- **Missing facts:** Only evaluated when a clause addresses entry without notice.
- **Authorities:** RTA s. 23 (`RTA-s23`) · primary `RTA-s23`
- **Tests:** golden:L06, unit:ENT-003

### RNT-001: Rent increase notice: at least 3 tenancy months (monthly periodic)

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 14(1)(b): a rent increase in a monthly tenancy needs at least 3 tenancy months' written notice.
- **Applies when:** Monthly periodic tenancy, and a clause states the notice given before a rent increase.
- **Trigger facts:** rent_increase_notice · **Required facts:** rent_increase_notice, tenancy_type, rent_period
- **Exceptions:** Weekly tenancies need 12 tenancy weeks; other periodic tenancies 90 days (not assessed here).
- **Missing facts:** If the tenancy type or rent period is unknown, return No clear match.
- **Authorities:** RTA s. 14 (`RTA-s14`); Housing: Rent Increases (CPLEA) (`CPLEA-rent`) · primary `RTA-s14`
- **Tests:** golden:L03, golden:L07, unit:RNT-001

### RNT-002: Periodic tenancy: at most one rent increase per 365 days

- [ ] Owner reviewed
- **Condition assessed:** Residential Tenancies Ministerial Regulation s. 3(1): no increase until at least 365 days after the start of the tenancy or the last increase.
- **Applies when:** Periodic tenancy, and a clause states how often rent may be increased.
- **Trigger facts:** rent_increase_interval_months · **Required facts:** rent_increase_interval_months, tenancy_type
- **Exceptions:** none recorded
- **Missing facts:** If the tenancy type is unknown, return No clear match.
- **Authorities:** Alta Reg 211/2004 s. 3 (`REG211-s3`); RTA s. 14 (`RTA-s14`) · primary `REG211-s3`
- **Tests:** golden:L07, unit:RNT-002

### RNT-003: No rent increase during a fixed term of one year or more

- [ ] Owner reviewed
- **Condition assessed:** Residential Tenancies Ministerial Regulation s. 3(3): rent can't be increased during a fixed term of one year or more.
- **Applies when:** Fixed-term tenancy of 12 months or more, and a clause allows increasing rent during the term.
- **Trigger facts:** rent_increase_during_fixed_term · **Required facts:** rent_increase_during_fixed_term, tenancy_type, fixed_term_months
- **Exceptions:** Consecutive fixed terms under one year follow the 365-day rule in s. 3(4) (not assessed).
- **Missing facts:** If the term length is unknown, return No clear match.
- **Authorities:** Alta Reg 211/2004 s. 3 (`REG211-s3`) · primary `REG211-s3`
- **Tests:** golden:L08, unit:RNT-003

### SUB-001: Sublet/assignment consent not refused without reasonable grounds

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 22(2): the landlord must not refuse consent to a sublease or assignment unless there are reasonable grounds.
- **Applies when:** A clause addresses subletting or assignment and the landlord's consent.
- **Trigger facts:** sublet_refusal_any_reason · **Required facts:** sublet_refusal_any_reason
- **Exceptions:** Requiring written consent is allowed (s. 22(1)).
- **Missing facts:** Only evaluated when a clause addresses consent to sublet or assign.
- **Authorities:** RTA s. 22 (`RTA-s22`) · primary `RTA-s22`
- **Tests:** golden:L06, golden:L01, unit:SUB-001

### SUB-002: No fee for sublet/assignment consent

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 22(6): a landlord must not charge a fee or other consideration for giving consent.
- **Applies when:** A clause charges for the landlord's consent to sublet or assign.
- **Trigger facts:** sublet_consent_fee · **Required facts:** sublet_consent_fee
- **Exceptions:** none recorded
- **Missing facts:** Only evaluated when a consent fee is stated.
- **Authorities:** RTA s. 22 (`RTA-s22`) · primary `RTA-s22`
- **Tests:** golden:L06, unit:SUB-002

### END-001: Fixed term ends without the tenant giving notice

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 15: notice to terminate is not required to end a fixed term tenancy, despite any agreement to the contrary.
- **Applies when:** Fixed-term tenancy, and a clause requires notice to end it on its end date.
- **Trigger facts:** fixed_term_end_notice_required · **Required facts:** fixed_term_end_notice_required
- **Exceptions:** Parties may separately agree to a new tenancy; an implied periodic tenancy may arise if the tenant stays (s. 13).
- **Missing facts:** Only evaluated when a clause addresses ending the fixed term.
- **Authorities:** RTA s. 15 (`RTA-s15`) · primary `RTA-s15`
- **Tests:** golden:L08, unit:END-001

### END-002: Monthly periodic: tenant notice of one tenancy month

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 8(1)(a) with s. 3(1): a tenant may end a monthly periodic tenancy with one full tenancy month's notice; a longer requirement would waive this right.
- **Applies when:** Monthly periodic tenancy, and a clause states how much notice the tenant must give to move out.
- **Trigger facts:** periodic_tenant_notice · **Required facts:** periodic_tenant_notice, tenancy_type, rent_period
- **Exceptions:** none recorded
- **Missing facts:** If the tenancy type or rent period is unknown, return No clear match.
- **Authorities:** RTA s. 8 (`RTA-s8`); RTA s. 3 (`RTA-s3`) · primary `RTA-s8`
- **Tests:** golden:L07, golden:L03, unit:END-002

### GEN-001: No waiver of rights under the Act

- [ ] Owner reviewed
- **Condition assessed:** RTA s. 3(1): any waiver or release by a tenant of the rights, benefits or protections under the Act is void.
- **Applies when:** A clause says the tenant waives or gives up rights or protections under the Residential Tenancies Act.
- **Trigger facts:** rta_waiver · **Required facts:** rta_waiver
- **Exceptions:** none recorded
- **Missing facts:** Only evaluated when a clause addresses waiver.
- **Authorities:** RTA s. 3 (`RTA-s3`) · primary `RTA-s3`
- **Tests:** golden:L04, unit:GEN-001

## Research leads (never produce a conclusion)

- **LEAD-LATE-FEE: Late-payment fees.** No current Alberta statute or regulation setting a general limit on late fees was verified (the 2020 regulation was temporary). Authorities: Alta Reg 55/2020 s. 2; Housing: Fees (CPLEA).
- **LEAD-BREAK-FEE: Lease-break fees and liquidated damages.** The Act sets no fixed lease-break fee; the landlord's claim depends on actual losses and mitigation (s. 27), which this tool can't assess. Authorities: RTA s. 27; Housing: Fees (CPLEA).
- **LEAD-INCENTIVE: Move-in incentive repayment (clawback).** We found no specific primary authority on incentive clawbacks; outcomes depend on contract law and facts. Authorities: Housing: Fees (CPLEA).
- **LEAD-REPAIRS: Repair responsibilities.** s. 16(c) requires premises to meet minimum public-health housing standards; whether a repair clause conflicts depends on the standards and facts, which this tool doesn't verify. Authorities: RTA s. 16.
- **LEAD-PETS: Pet terms.** The Act has no pet-specific provision we verified; condo bylaws and other laws may apply. Authorities: none verified.
- **LEAD-UTILITIES: Utilities.** The Act has no utilities-allocation rule we verified; utility terms are generally contractual. Authorities: none verified.

## Source corpus

### Residential Tenancies Act (SA 2004, c R-17.1) [legislation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=r17p1.cfm&leg_type=Acts&isbncln=9780779862757&display=html
- Current as of: 2026-05-14 · checked 2026-11-20 · © Alberta King's Printer, 2004.
- `RTA-s2` s. 2, Application of Act
  - > s. 2(1): Subject to subsection (2), this Act applies only to tenancies of residential premises.
  - > s. 2(2): This Act does not apply to
  - > s. 2(2)(a): a mobile home site as defined in the Mobile Home Sites Tenancies Act,
  - > s. 2(2)(b): premises occupied for business purposes with living accommodation attached and rented under a single agreement,
  - > s. 2(2)(c): rooms in the living quarters of the landlord, if the landlord actually resides in those quarters,
  - > s. 2(2)(d): a hotel, motel, motor hotel, resort, lodge or tourist camp, a cottage or cabin located in a campground, or a trailer park, tourist home, bed and breakfast establishment or farm vacation home, if a person resides there for less than 6 consecutive months,
  - > s. 2(2)(e): a tenancy agreement between an educational institution as landlord and a student of that institution as tenant if the tenant does not have exclusive possession of a self-contained dwelling unit,
- `RTA-s3` s. 3, Waiver void; required statement
  - > s. 3(1): Any waiver or release by a tenant of the rights, benefits or protections under this Act is void.
  - > s. 3(2): If a residential tenancy agreement is in writing, the agreement must contain the following statement in print larger than the other print in the agreement: The tenancy created by this agreement is governed by the Residential Tenancies Act and if there is a conflict between this agreement and the Act, the Act prevails.
- `RTA-s8` s. 8, Monthly periodic tenancy — notice to terminate
  - > s. 8(1): A notice to terminate a monthly tenancy must be served
  - > s. 8(1)(a): by a tenant on the tenant’s landlord, on or before the first day of a tenancy month to be effective on the last day of that tenancy month, or
  - > s. 8(1)(b): by a landlord on the landlord’s tenant, on or before the first day of a notice period to be effective on the last day of the notice period.
- `RTA-s14` s. 14, Rent increase — notice and timing
  - > s. 14(1): A landlord shall not increase the rent payable under a residential tenancy agreement or recover any additional rent resulting from an increase unless the landlord serves on the tenant a written notice of the increase in rent
  - > s. 14(1)(a): in respect of a weekly tenancy, at least 12 tenancy weeks,
  - > s. 14(1)(b): in respect of a monthly tenancy, at least 3 tenancy months, and
  - > s. 14(1)(c): in respect of any other periodic tenancy, at least 90 days, before the date on which the increase is to be effective.
  - > s. 14(4): A landlord shall not increase the rent payable under a residential tenancy agreement or recover any additional rent resulting from an increase unless the prescribed amount of time has passed, which shall not be less than 1 year.
  - > s. 14(6): A notice of increase in rent that does not comply with or is not given in accordance with this section is void.
- `RTA-s15` s. 15, Fixed term tenancy ends without notice
  - > s. 15: Notwithstanding any agreement to the contrary, notice to terminate is not required in order to terminate a fixed term tenancy.
- `RTA-s16` s. 16, Landlord's covenants
  - > s. 16: The following covenants of the landlord form part of every residential tenancy agreement:
  - > s. 16(a): that the premises will be available for occupation by the tenant at the beginning of the tenancy;
  - > s. 16(b): that, subject to section 23, neither the landlord nor a person having a claim to the premises under the landlord will in any significant manner disturb the tenant’s possession or peaceful enjoyment of the premises;
  - > s. 16(c): that the premises will meet at least the minimum standards prescribed for housing premises under the Public Health Act and regulations.
- `RTA-s22` s. 22, Assignment and sublease
  - > s. 22(1): Subject to subsection (4), no assignment or sublease of a residential tenancy agreement by a tenant is valid without the written consent of the landlord.
  - > s. 22(2): A landlord shall not refuse consent to an assignment or sublease unless there are reasonable grounds for the refusal.
  - > s. 22(6): A landlord shall not charge a fee or other consideration for giving consent to an assignment or sublease.
- `RTA-s23` s. 23, Landlord's right of entry
  - > s. 23(2): A landlord is entitled to enter residential premises rented by the landlord without consent or notice if the landlord has reasonable grounds to believe that
  - > s. 23(2)(a): an emergency requires the landlord to enter the premises, or
  - > s. 23(2)(b): the tenant has abandoned the premises.
  - > s. 23(4): A landlord is not entitled to enter residential premises under subsection (3) unless
  - > s. 23(4)(a): the notice is served on the tenant at least 24 hours before the time of entry,
  - > s. 23(4)(c): the entry is between 8 a.m. and 8 p.m.
  - > s. 23(5): A notice under subsection (3) must
- `RTA-s27` s. 27, Tenant's breach — landlord's damages and mitigation
  - > s. 27(4): Notwithstanding subsection (3)(b), a landlord shall make reasonable efforts to mitigate the damages for the loss of the benefits of the residential tenancy agreement.
- `RTA-s43` s. 43, Security deposit — maximum and no increase
  - > s. 43(1): A landlord shall not require a tenant to provide a security deposit that is greater than one month’s rent under the residential tenancy agreement or that is greater than the rent that would be payable for one month under the residential tenancy agreement if the rent were payable monthly.
  - > s. 43(2): A landlord shall not require a tenant to pay an increase in a security deposit.
- `RTA-s45` s. 45, Interest on security deposit
  - > s. 45(1): Subject to subsection (2), a landlord shall pay annually to the tenant interest calculated at the prescribed rate on a security deposit consisting of money.
  - > s. 45(2): If a security deposit consists of money, a tenant and the tenant’s landlord may agree in writing that the interest on the security deposit shall not be paid annually and in that case the interest shall be compounded annually and be paid to the tenant on the expiration or termination of the tenancy.
- `RTA-s46` s. 46, Return of security deposit
  - > s. 46(2): A landlord who holds a security deposit shall, within 10 days after the day on which the tenant gives up possession of the residential premises,
  - > s. 46(2)(a): deliver the security deposit to the tenant,
  - > s. 46(2)(b): if all or part of the security deposit has been deducted in accordance with the conditions agreed to by the tenant, deliver to the tenant the balance of the deposit, if any, and a statement of account showing the amount of the deposit used, or
  - > s. 46(2)(c): if the landlord is entitled to make a deduction from the security deposit in accordance with the conditions agreed to by the tenant but is unable to determine the correct amount of the deduction, deliver to the tenant the balance of the deposit, if any, that the landlord does not intend to use and an estimated statement of account of the anticipated deduction and, within 30 days after the day on which the tenant gives up possession of the residential premises, deliver to the tenant the remaining balance of the deposit, if any, and a final statement of account.
  - > s. 46(5): No deduction may be made from a tenant’s security deposit for normal wear and tear to the residential premises during the period of the tenant’s tenancy.
  - > s. 46(6): A landlord shall not make a deduction from a tenant’s security deposit for damages to the residential premises unless the requirements respecting inspection reports under section 19 have been met.

### Residential Tenancies Ministerial Regulation (Alta Reg 211/2004) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2004_211.cfm&leg_type=Regs&isbncln=9780779863686&display=html
- Current as of: 2026-06-29 · checked 2026-11-20 · © Alberta King's Printer, 2004.
- `REG211-s3` s. 3, Rent increase timing
  - > s. 3(1): Despite any agreement, declaration, waiver or statement to the contrary, for the purposes of section 14(4) of the Act, a landlord shall not increase the rent payable by a tenant under a residential tenancy agreement in respect of a periodic tenancy or recover any additional rent resulting from an increase unless at least 365 days has passed since
  - > s. 3(1)(a): the commencement of the tenancy, whether the tenancy commenced before or after the coming into force of this section, or
  - > s. 3(1)(b): the last increase in rent, whichever is later.
  - > s. 3(3): Despite any agreement, declaration, waiver or statement to the contrary, a landlord shall not increase the rent payable by a tenant under a residential tenancy agreement in respect of a fixed term tenancy for a term of one year or more or recover any additional rent resulting from an increase during the term of the tenancy.

### Security Deposit Interest Rate Regulation (Alta Reg 190/2004) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2004_190.cfm&leg_type=Regs&isbncln=9780779750269&display=html
- Current as of: 2004-09-08 · checked 2026-11-20 · © Alberta King's Printer, 2004.
- `REG190-s2` s. 2, Security deposit interest rate
  - > s. 2: For the purposes of section 45(1) of the Residential Tenancies Act and section 50(1) of the Mobile Home Sites Tenancies Act, the annual rate of interest for 2005 and each following year is the rate that is 3% below the rate of interest that is in effect on November 1 of the previous year for cashable one-year guaranteed investment certificates held or offered by Alberta Treasury Branches Financial.

### Residential Tenancies Exemption Regulation (Alta Reg 189/2004) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2004_189.cfm&leg_type=Regs&isbncln=9780779859733&display=html
- Current as of: 2025-12-18 · checked 2026-11-20 · © Alberta King's Printer, 2004.

### Subsidized Public Housing Regulation (Alta Reg 191/2004) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2004_191.cfm&leg_type=Regs&isbncln=9780779837151&display=html
- Current as of: 2023-01-01 · checked 2026-11-20 · © Alberta King's Printer, 2004.

### Residential Tenancy Dispute Resolution Service Regulation (Alta Reg 98/2006) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2006_098.cfm&leg_type=Regs&isbncln=9780779842490&display=html
- Current as of: 2023-04-01 · checked 2026-11-20 · © Alberta King's Printer, 2006.

### Termination of Tenancy (Domestic Violence) Regulation (Alta Reg 130/2016) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2016_130.cfm&leg_type=Regs&isbncln=9780779832774&display=html
- Current as of: 2022-09-27 · checked 2026-11-20 · © Alberta King's Printer, 2016.

### Late Payment Fees and Penalties Regulation (Alta Reg 55/2020) [regulation]

- URL: https://kings-printer.alberta.ca/1266.cfm?page=2020_055.cfm&leg_type=Regs&isbncln=9780779816958&display=html
- Current as of: 2020-03-30 · checked 2026-11-20 · © Alberta King's Printer, 2020.
- Note: Temporary rule limited to April 1 – June 30, 2020. It does not regulate late fees today.
- `REG55-s2` s. 2, Late fees (temporary 2020 rule)
  - > s. 2: Notwithstanding any provision in a residential tenancy agreement referred to in section 1, a landlord shall not charge a fee or penalty for late payments of rent or non-payment of rent by tenants between April 1, 2020 and June 30, 2020.

### Security Deposits (LandlordAndTenant.org, CPLEA) (CPLEA guidance, Jan. 2024) [guidance]

- URL: https://www.landlordandtenant.org/security-deposits/
- Current as of: not stated · checked 2026-11-19
- `CPLEA-deposits` Security deposits, Guidance: security deposits

### Housing: Fees (CPLEA) (CPLEA guidance) [guidance]

- URL: https://www.cplea.ca/housing/fees/
- Current as of: not stated · checked 2026-11-19
- `CPLEA-fees` Fees, Guidance: rental fees

### Housing: Rent Increases (CPLEA) (CPLEA guidance, 2025) [guidance]

- URL: https://www.cplea.ca/housing/rent-increases/
- Current as of: not stated · checked 2026-11-19
- `CPLEA-rent` Rent increases, Guidance: rent increases

## Reproduction terms

Alberta King's Printer permits reproduction of Alberta statutes and regulations without permission or charge, provided due diligence is exercised to ensure accuracy (https://kings-printer.alberta.ca/copyright.cfm, checked 2026-11-19). The official Statutes and Regulations should be consulted for all purposes of interpreting and applying the law. CPLEA guidance is linked and summarized, not reproduced.
