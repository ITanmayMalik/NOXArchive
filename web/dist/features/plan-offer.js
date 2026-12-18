import { price } from "./plans.js";
import { pricingBreakdown } from "./pricing-data.js";

/** Shows one price and compact billing terms; the review sheet contains the full calculation. @param {object} plan Catalog plan. @param {boolean} annual Whether annual billing is selected. @returns {string} Concise pricing presentation. */
export function planOffer(plan, annual) {
  if (plan.id === "guest") return `<div class="plan-pricing plan-free-pricing"><div class="plan-price"><strong>CA$0</strong><span>no account</span></div><p class="plan-price-detail">Local browser/device storage only.</p><p class="plan-savings-line plan-savings-free">Zero server writes, sync, or backup.</p></div>`;
  if (!plan.monthlyCents) return `<div class="plan-pricing plan-free-pricing"><div class="plan-price"><strong>CA$0</strong><span>/ ${annual ? "year" : "month"}</span></div><p class="plan-price-detail">Free forever. No card needed.</p><p class="plan-savings-line">200 MB pooled workspace storage.</p></div>`;
  const bill = pricingBreakdown(plan, annual);
  return `<div class="plan-pricing"><div class="plan-price"><strong>${price(bill.total)}</strong><span>/ ${plan.perSeat?"person / ":""}${annual ? "year" : "month"}</span></div><p class="plan-price-detail">${annual ? `${price(bill.monthlyEquivalent)}/${plan.perSeat?"person/":""}month equivalent · billed yearly` : "Billed monthly"}</p><p class="plan-savings-line">${annual ? `Save ${price(bill.totalSaving)}${plan.perSeat?" per person":""} a year${plan.perSeat?" · 10% off at 11+ seats":""}` : plan.perSeat ? "Min. 2 seats · 10% off at 11+ seats" : `Save ${plan.annualDiscount}% with annual`}</p></div>`;
}
