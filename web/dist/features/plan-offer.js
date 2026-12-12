import { price } from "./plans.js";
import { pricingBreakdown } from "./pricing-data.js";

/** Shows one price and compact billing terms; the review sheet contains the full calculation. @param {object} plan Catalog plan. @param {boolean} annual Whether annual billing is selected. @returns {string} Concise pricing presentation. */
export function planOffer(plan, annual) {
  if (!plan.monthlyCents) return `<div class="plan-pricing plan-free-pricing"><div class="plan-price"><strong>$0</strong><span>/ month</span></div><p class="plan-price-detail">Free forever. No card needed.</p><p class="plan-savings-line">Just create an account.</p></div>`;
  const bill = pricingBreakdown(plan, annual);
  return `<div class="plan-pricing"><div class="plan-price"><strong>${price(bill.total)}</strong><span>/ ${plan.perSeat?"person / ":""}${annual ? "year" : "month"}</span></div><p class="plan-price-detail">${annual ? `${price(bill.monthlyEquivalent)}/${plan.perSeat?"person/":""}month equivalent · billed yearly` : "Billed monthly"}</p><p class="plan-savings-line">${annual ? plan.annualRenewalCents ? `About 2 months free · first year<br>Then ${price(plan.annualRenewalCents)}/year` : `Save ${price(bill.totalSaving)}${plan.perSeat?" per person":""} a year` : `Save ${plan.annualDiscount}% with annual`}</p></div>`;
}
