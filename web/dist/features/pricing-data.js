import { annualCents } from "./plans.js";

/** Reconciles sequential discounts with the exact payable invoice. @param {object} plan Plan catalog record. @param {boolean} annual Whether the invoice is yearly. @returns {object} Standard amount, separate discounts, invoice and effective savings. */
export function pricingBreakdown(plan, annual = false) {
  const periods = annual ? 12 : 1;
  const standard = (plan.standardMonthlyCents ?? plan.monthlyCents) * periods;
  const launchSubtotal = plan.monthlyCents * periods;
  const total = annual ? annualCents(plan) : plan.monthlyCents;
  return {
    standard, total,
    launchSaving: standard - launchSubtotal,
    annualSaving: launchSubtotal - total,
    totalSaving: standard - total,
    savingPercent: standard ? Math.round((standard - total) / standard * 1000) / 10 : 0,
    monthlyEquivalent: annual ? Math.round(total / 12) : total,
  };
}
