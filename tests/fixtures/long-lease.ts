/**
 * A synthetic 30-page residential lease for long-document tests. Developer-authored and generated
 * deterministically: no real people, addresses or source wording. Not part of the evaluation set.
 *
 *  - page 1: parties, Alberta premises, term
 *  - page 2: entry on 12 hours' notice (a potential conflict the checks should surface)
 *  - page 3: a security deposit "as adjusted under Schedule B" (Schedule B is on page 28, so a
 *    review of pages 1-10 must not draw a conclusion on it and must say what is missing)
 *  - pages 4-27, 29-30: neutral house rules (parking, waste, keys...) to reach realistic length
 *  - page 28: Schedule B
 */
const TOPICS = [
  ["Parking", "One parking stall is assigned to the Premises. The Tenant will keep the stall clear of stored items and will not repair vehicles in it, other than minor cleaning."],
  ["Waste and Recycling", "Household waste goes in the bins in the enclosure behind the building. Recycling is sorted according to the municipal guide posted beside the bins."],
  ["Keys and Fobs", "The Tenant receives two door keys and one building fob. Lost keys should be reported promptly so that the building can remain secure for all occupants."],
  ["Smoke Alarms", "The Premises have working smoke alarms. The Tenant will not disconnect them and will tell the Landlord if an alarm chirps or appears to be faulty."],
  ["Appliances", "The refrigerator, stove and dishwasher are supplied with the Premises. The Tenant will use them for their ordinary purpose and keep them reasonably clean."],
  ["Window Coverings", "Blinds are provided on every window. The Tenant may add curtains on their own rods provided the blinds remain in place and in working order."],
  ["Snow and Ice", "Common walkways are cleared by the building's contractor. The Tenant will keep the balcony free of heavy accumulations of snow during winter months."],
  ["Storage", "A storage locker is assigned to the Premises. Flammable liquids, propane cylinders and perishable goods may not be kept in the locker at any time."],
  ["Bicycles", "Bicycles may be kept in the bicycle room or inside the Premises. They may not be chained to railings, stairwells or other shared fixtures of the building."],
  ["Balconies", "The balcony may be used for seating and plants. Barbecues must be electric, and nothing may be hung over the railing or thrown from the balcony."],
  ["Laundry Room", "The shared laundry room is open from seven in the morning until ten at night. Machines should be emptied promptly so that other residents can use them."],
  ["Plumbing Care", "Only toilet paper may be flushed. Grease should be cooled and placed in the waste rather than poured into sinks, to keep the drains running freely."],
  ["Common Areas", "Hallways, stairwells and the lobby are shared spaces. Personal items such as shoes, mats and furniture may not be left in them, for fire safety reasons."],
  ["Mail", "A mailbox is assigned to the Premises. Parcels that do not fit are held at the front desk or left in the parcel room, depending on the courier."],
  ["Internet and Cable", "The building is wired for internet and cable service. The Tenant arranges any service directly with a provider of their choosing."],
  ["Pest Prevention", "Food should be stored in closed containers. The Tenant will tell the Landlord promptly if they see signs of insects or rodents in the Premises."],
] as const;

const scheduleB = (dep: number) => `SCHEDULE B — DEPOSIT ADJUSTMENTS
B1. This Schedule forms part of the agreement and is referred to in clause ${dep}.
B2. The amount payable under clause ${dep} is the amount stated in that clause, reduced by any amount the Landlord agrees in writing to waive.
B3. No other adjustment applies to the security deposit.`;

function filler(start: number, seed: number, minChars: number) {
  const out: string[] = [];
  let n = start;
  let i = seed;
  while (out.join("\n").length < minChars) {
    const [title, body] = TOPICS[i % TOPICS.length];
    const extra = TOPICS[(i + 5) % TOPICS.length][1];
    out.push(`${n}. ${title}. ${body} ${extra}`);
    n++;
    i++;
  }
  return { text: out.join("\n"), next: n };
}

export function longLeasePages(count = 30, charsPerPage = 1850): string[] {
  const pages: string[] = [
    `RESIDENTIAL TENANCY AGREEMENT — LONG FORM (SYNTHETIC TEST DOCUMENT, NOT A REAL LEASE)
Landlord: Sample Holdings Ltd. ("Landlord"). Tenant: Sample Tenant ("Tenant").
1. Premises. Unit 0 of a sample building in Calgary, Alberta (the "Premises").
2. Term. A fixed term of twelve months beginning on the first day of the month after signing.
3. Rent. Rent is $1,200 per month, payable on the first day of each month.
The tenancy created by this agreement is governed by the Residential Tenancies Act and if there is a conflict between this agreement and the Act, the Act prevails.`,
  ];
  const pad = (head: string, next: number, seed: number) => {
    const f = filler(next, seed, charsPerPage - head.length);
    return { text: `${head}
${f.text}`, next: f.next };
  };
  const p2 = pad(`4. Entry. The Landlord may enter the Premises after giving the Tenant 12 hours written notice.
5. Quiet Enjoyment. The Tenant may use the Premises as a private home.`, 6, 2);
  pages.push(p2.text);
  const dep = p2.next;
  const p3 = pad(`${dep}. Security Deposit. The Tenant will pay a security deposit of $1,200, as adjusted under Schedule B.
${dep + 1}. Utilities. The Tenant pays electricity; heat and water are included in the rent.`, dep + 2, 3);
  pages.push(p3.text);
  let next = p3.next;
  for (let p = 4; p <= count; p++) {
    if (p === 28) {
      pages.push(scheduleB(dep));
      continue;
    }
    const f = filler(next, p, charsPerPage);
    pages.push(f.text);
    next = f.next;
  }
  return pages;
}
