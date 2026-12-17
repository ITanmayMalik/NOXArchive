import { PLANS, annualCents, seatQuote } from './planData.js';

export const VERIFIED_ON = '2026-12-15';
export const FX = Object.freeze({ rate: 1.4412, date: '2026-12-15', source: 'https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date=2026-12-15&end_date=2026-12-15' });
export const cad = cents => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', currencyDisplay: 'code' }).format(cents / 100);
const tier = (name, monthly, annualMonthly, extra = {}) => ({ name, monthly, annualMonthly, ...extra });
export const VENDORS = [
  { id: 'slack', name: 'Slack', source: 'https://slack.com/pricing', tiers: {
    free: tier('Free', 0, 0, { note: '90-day searchable message history.' }),
    standard: tier('Pro', 875, 725), premium: tier('Business+', 1800, 1500),
  } },
  { id: 'jira', name: 'Jira', source: 'https://wac-cdn-a.atlassian.com/licensing/future-pricing/cloud/list/pricing-tables', tiers: {
    free: tier('Free', 0, 0, { maxUsers: 10, note: 'Up to 10 users.' }),
    standard: tier('Standard', 970, null, { annualTiers: [[10,95000],[15,145000],[25,245000],[50,485000],[100,970000]] }),
    premium: tier('Premium', 1960, null, { annualTiers: [[10,195000],[15,295000],[25,490000],[50,980000],[100,1950000]] }),
  } },
  { id: 'trello', name: 'Trello', source: 'https://trello.com/pricing', tiers: {
    free: tier('Free', 0, 0, { maxUsers: 10, note: 'Up to 10 collaborators and 10 boards per workspace.' }),
    standard: tier('Standard', 600, 500), premium: tier('Premium', 1250, 1000),
  } },
  { id: 'notion', name: 'Notion', source: 'https://www.notion.com/pricing', tiers: {
    free: tier('Free', 0, 0, { note: 'Individual use; teams have a limited block trial.' }),
    standard: tier('Plus', 1200, 1000), premium: tier('Business', 2400, 2000),
  } },
];

/** Exact period totals: convert each vendor invoice once; respect Jira annual seat bands. */
export function vendorQuote(vendor, tierId, people, annual) {
  const plan = vendor.tiers[tierId];
  if (!plan) throw new Error('Unknown comparison plan.');
  if (plan.maxUsers && people > plan.maxUsers) return { vendor, plan, unavailable: true, note: `Free supports at most ${plan.maxUsers} users.` };
  let billedSeats = people;
  let usd;
  if (annual && plan.annualTiers) {
    const band = plan.annualTiers.find(([limit]) => people <= limit);
    if (!band) throw new Error('Team exceeds the published comparison range.');
    [billedSeats, usd] = band;
  } else usd = annual ? plan.annualMonthly * 12 * people : plan.monthly * people;
  return { vendor, plan, usd, billedSeats, total: Math.round(usd * FX.rate), note: plan.annualTiers && annual ? `Annual ${billedSeats}-user tier, paid upfront.` : plan.note ?? 'Per paid user.' };
}

export function comparisonQuote({ planId, people, annual, selected }) {
  if (!Number.isSafeInteger(people) || people < 1 || people > 99) throw new Error('Choose 1 to 99 people.');
  const plan = PLANS[planId];
  if (!plan || planId === 'guest') throw new Error('Choose an Archive plan.');
  if (planId === 'solo' && people !== 1) throw new Error('Unlimited Solo is for one person.');
  const archive = plan.perSeat ? seatQuote(plan, annual, people).total : (annual ? annualCents(plan) : plan.monthlyCents) * people;
  const rows = VENDORS.filter(v => Object.hasOwn(selected, v.id)).map(v => vendorQuote(v, selected[v.id], people, annual));
  const valid = rows.every(row => !row.unavailable);
  const competitors = valid ? rows.reduce((total, row) => total + row.total, 0) : null;
  return { archive, competitors, saving: valid ? competitors - archive : null, rows, valid };
}
