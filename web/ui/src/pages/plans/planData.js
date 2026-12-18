// Framework-free plan catalog shared with the legacy app (dist/features). Keeps prices and rules identical.
import { PLANS, annualCents, currentPlan, price } from "../../../../dist/features/plans.js";
import { planFeatures, planStorageLabel } from "../../../../dist/features/plan-features.js";
import { pricingBreakdown } from "../../../../dist/features/pricing-data.js";
import { seatQuote, BUSINESS_SEATS } from "../../../../dist/features/seat-pricing.js";
import { ENTERPRISE_CONTACT } from "../../../../dist/features/enterprise-contact.js";
import { signedInAccount } from "../../../../dist/features/cloud/account-session.js";

export { PLANS, annualCents, currentPlan, price, pricingBreakdown, seatQuote, BUSINESS_SEATS, ENTERPRISE_CONTACT, signedInAccount, planFeatures, planStorageLabel };

/** All five published tiers in card order. */
export const CARD_PLANS = [PLANS.guest, PLANS.free, PLANS.premium, PLANS.business, PLANS.solo];

/** Card heading and one-line description. */
export function planTitle(plan) {
  return plan.id === "business" ? "Business" : plan.name;
}
export function planDescription(plan) {
  if (plan.id === "guest") return "No account, this device only.";
  if (plan.id === "free") return "Free forever · No card needed.";
  if (plan.id === "premium") return "For growing teams.";
  if (plan.id === "solo") return "Business limits on one individual account.";
  return "For business owners buying seats for their team.";
}

/** Short pooled storage summary for tables and dialogs (never promises unlimited storage). */
export const storageLabel = (plan) => planStorageLabel(plan);

/** Comparison cell text across all 5 tiers and 12 checklist rows. */
export function comparisonCell(plan, rowIndex, feature) {
  if (rowIndex === 0) return plan.id === "guest" ? "Unlimited local" : plan.projects === null ? "Unlimited" : `${plan.projects} total`;
  if (rowIndex === 1) return plan.id === "guest" ? "1 (this device)" : plan.perSeat ? `Up to ${plan.members} / project · 2–99 seats` : plan.id === "solo" ? `Up to ${plan.members} / project (own account)` : `Up to ${plan.members} / project`;
  if (rowIndex === 2) return `${plan.noteBytes / 1_000_000} MB note · ${plan.uploadBytes / 1_000_000} MB upload · ${planStorageLabel(plan)}`;
  if (rowIndex === 4) return plan.id === "free" ? "Project chats only" : feature.included ? "Included" : "Not included";
  if (rowIndex === 8) return !feature.included ? "Not included" : plan.id === "business" ? `${plan.vaultKeys} keys / project (shared)` : `${plan.vaultKeys} keys / project`;
  if (rowIndex === 9) return feature.included ? "Reports live · Automations soon" : "Not included";
  if (rowIndex === 10) return feature.included ? "Included (coming soon)" : "Not included";
  if (rowIndex === 11) return feature.included ? "Included" : "No sync or backup";
  return feature.included ? "Included" : "Not included";
}
