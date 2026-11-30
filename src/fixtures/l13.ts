/**
 * L13: a realistic multi-page synthetic lease (8 pages). Written from scratch by the project team.
 * Its page layout follows the general shape of a long-form Alberta residential lease (dense pages
 * of lettered sub-clauses, a short page, a numbered rules schedule, a signature page); no wording,
 * names, addresses, amounts or other details come from any real document.
 *
 * Exercises: cross-references between pages (clause 6(d) depends on clause 4(c); clause 7 depends
 * on a Schedule B that is not attached; Schedule A item 9 refers back to clause 13), page-dependent
 * conditions, lawful and conflicting terms side by side, and a review that only fits partly.
 */
const ACT =
  "The tenancy created by this agreement is governed by the Residential Tenancies Act and if there is a conflict between this agreement and the Act, the Act prevails.";

export const L13_PAGES: string[] = [
  // ---- page 1: parties, premises, term, rent ----
  `RESIDENTIAL TENANCY AGREEMENT — LONG-FORM SAMPLE
SYNTHETIC SAMPLE FOR DEMONSTRATION. NOT A REAL LEASE.
Landlord: Sample Property Co. ("Landlord")
Tenant: Sample Tenant ("Tenant")
Premises: Suite 304, 1200 Placeholder Avenue NW, Edmonton, Alberta (the "Premises")

1. Definitions. In this agreement:
(a) "Term" means the fixed period described in clause 3;
(b) "Rent" means the monthly amount set out in clause 4, and does not include utilities paid separately under clause 9;
(c) "Building" means the apartment building in which the Premises are located, including its common areas, parking areas and grounds;
(d) "Rules" means the building rules in Schedule A, as they may be amended in writing from time to time for all residents of the Building.

2. Occupants. The Premises may be occupied only by the Tenant and the persons listed in this clause: none. Guests may stay for no more than 14 nights in any 60-night period without the Landlord's written consent, which will not be unreasonably withheld.

3. Term. This is a fixed term tenancy for a term of 12 months, beginning on the first day of the month following signing and ending on the last day of the twelfth month.

4. Rent.
(a) The Tenant will pay Rent of $1,850 per month, in advance, on or before the first day of each month.
(b) Rent is payable by pre-authorized debit or another method the Landlord accepts in writing. The Landlord will give a receipt on request for any payment made in cash.
(c) The Landlord may increase the rent once during the Term by giving the Tenant 60 days written notice.
(d) If the first day of the Term is not the first day of a month, Rent for the first partial month is prorated by day.

5. Late Payment and Charges.
(a) Rent not received by the fifth day of the month is late, and a late payment charge of $75 applies for each month in which rent is late.
(b) A charge of $40 applies to any payment returned by the Tenant's bank.
(c) Charges under this clause are not Rent.`,

  // ---- page 2: deposit, parking, entry ----
  `6. Security Deposit.
(a) On signing, the Tenant will pay a security deposit of $1,850, to be held in trust by the Landlord in an interest-bearing account.
(b) Interest on the security deposit will be paid to the Tenant as required by the Act.
(c) Within 10 days after the tenancy ends, the Landlord will return the security deposit with interest, or give the Tenant a statement of account for any deductions together with the balance.
(d) If the rent is increased under clause 4(c), the Tenant will pay an additional amount so that the security deposit equals the new monthly rent.
(e) The Landlord may deduct from the security deposit the cost of repainting the Premises at the end of the tenancy, including repainting required because of normal wear and tear.

7. Parking. One parking stall is available to the Tenant on the terms of the parking agreement attached as Schedule B. Any parking deposit is held on the terms set out in Schedule B.

8. Entry by the Landlord.
(a) The Landlord may enter the Premises to inspect, repair or show them after giving the Tenant at least 24 hours written notice stating the reason, the date and a time between 8 a.m. and 8 p.m.
(b) The Landlord may enter without notice in an emergency, or if the Landlord reasonably believes the Tenant has abandoned the Premises.
(c) The Landlord will not enter on a day of religious observance named by the Tenant in writing at the start of the tenancy.
(d) Entry in the company of a contractor, inspector or prospective tenant is permitted on the same notice as in paragraph (a).`,

  // ---- page 3: utilities, repairs, inspections ----
  `9. Utilities and Services.
(a) Heat and water are included in the Rent.
(b) The Tenant will arrange and pay for electricity, internet and telephone service directly with the provider of the Tenant's choice, beginning on the first day of the Term.
(c) If an included service is interrupted for reasons beyond the Landlord's control, the Landlord will restore it as soon as reasonably possible.

10. Condition of the Premises and Inspections.
(a) The Landlord and the Tenant will inspect the Premises together within one week before or after the Tenant moves in and again within one week before or after the Tenant moves out, and both will sign the inspection reports.
(b) The Tenant will report in writing any damage or needed repair as soon as the Tenant becomes aware of it.
(c) The Tenant is responsible for damage caused by the Tenant or the Tenant's guests, other than normal wear and tear.

11. Repairs and Maintenance.
(a) The Landlord will keep the Premises and the Building in a condition that meets the minimum standards for housing that apply in Alberta.
(b) The Tenant will keep the Premises reasonably clean and will replace light bulbs and furnace filters supplied by the Landlord.
(c) The Tenant will not make alterations, paint, or install fixtures without the Landlord's written consent.`,

  // ---- page 4: assignment and subletting, pets, insurance ----
  `12. Assignment and Subletting.
(a) The Tenant may not assign this agreement or sublet the Premises without the Landlord's written consent.
(b) The Landlord may refuse consent in its sole discretion, for any reason or for no reason.
(c) The Tenant will pay the Landlord an administration fee of $250 with each request for consent to assign or sublet.

13. Pets.
(a) No animal may be kept in the Premises without the Landlord's written consent, except an assistance animal permitted by law.
(b) If consent is given, the conditions in Schedule A, items 9 to 11, apply to the animal.
(c) The Tenant will pay for any damage caused by an animal kept in the Premises.

14. Insurance.
(a) The Tenant will carry tenant's insurance covering the Tenant's belongings and liability for at least $1,000,000 for the whole tenancy, and will give the Landlord proof of coverage on request.
(b) The Landlord's insurance does not cover the Tenant's belongings.

15. Use of the Premises. The Premises will be used only as a private residence. The Tenant will not carry on a business that brings customers to the Building.`,

  // ---- page 5: notices, ending the tenancy ----
  `16. Notices.
(a) Notices under this agreement must be in writing and may be delivered personally, by registered mail, or by any other method permitted by the Act.
(b) Notices to the Landlord may be delivered to the management office at the address posted in the Building lobby.

17. End of the Term.
(a) This tenancy ends on the last day of the Term without either party giving notice.
(b) If the parties wish to continue the tenancy after the Term, they may sign a new agreement before the Term ends.

18. Early Termination by the Tenant. If the Tenant wishes to leave before the Term ends, the Tenant may ask the Landlord to find a replacement tenant. The Landlord will make reasonable efforts to do so, and the Tenant remains responsible for Rent until a replacement tenant's tenancy begins or the Term ends, whichever is earlier.

19. Moving Out.
(a) At the end of the tenancy the Tenant will return all keys and fobs and leave the Premises reasonably clean.
(b) The Tenant will give the Landlord a forwarding address in writing.`,

  // ---- page 6: short page ----
  `20. Entire Agreement. This agreement, with Schedules A and B, is the entire agreement between the parties. Any change must be in writing and signed by both parties.

21. Severability. If any part of this agreement is found to be invalid, the rest of the agreement continues to apply.

22. Governing Law. ${ACT}

23. Schedules. Schedule A (Building Rules) and Schedule B (Parking Agreement) form part of this agreement.`,

  // ---- page 7: Schedule A rules ----
  `SCHEDULE A — BUILDING RULES
These Rules apply to all residents of the Building.
1. Quiet hours are from 10 p.m. to 7 a.m.
2. Smoking and vaping are not permitted anywhere in the Building or on balconies.
3. Barbecues on balconies must be electric.
4. Nothing may be hung over balcony railings.
5. Garbage and recycling must be placed in the bins in the waste room.
6. Bicycles must be kept in the bicycle room or inside the Premises.
7. Hallways and stairwells must be kept clear of personal items.
8. The laundry room is open from 7 a.m. to 10 p.m.
9. An animal permitted under clause 13 must be leashed or carried in common areas.
10. Animal waste must be picked up immediately and placed in the waste room bins.
11. An animal may not be left alone on a balcony.
12. Moving in or out must be booked with the management office in advance.
13. The elevator must be padded for moves.
14. Window coverings visible from outside must be white or neutral in colour.
15. Water beds are not permitted.
16. Lost fobs must be reported promptly so they can be deactivated.
17. Visitor parking is for visitors only.
18. Residents are responsible for the conduct of their guests in common areas.`,

  // ---- page 8: signatures ----
  `SIGNATURES
Landlord: Sample Property Co., by its authorized representative
Signature: ______________________   Date: ____________
Tenant: Sample Tenant
Signature: ______________________   Date: ____________
The Tenant acknowledges receiving a copy of this agreement and of Schedule A.`,
];
