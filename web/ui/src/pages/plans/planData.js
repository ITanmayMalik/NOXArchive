// Framework-free plan catalog shared with the legacy app (dist/features). Keeps prices and rules identical.
import { PLANS, annualCents, currentPlan, price } from "../../../../dist/features/plans.js";
import { pricingBreakdown } from "../../../../dist/features/pricing-data.js";
import { seatQuote, BUSINESS_SEATS } from "../../../../dist/features/seat-pricing.js";
import { ENTERPRISE_CONTACT } from "../../../../dist/features/enterprise-contact.js";
import { signedInAccount } from "../../../../dist/features/cloud/account-session.js";

export { PLANS, annualCents, currentPlan, price, pricingBreakdown, seatQuote, BUSINESS_SEATS, ENTERPRISE_CONTACT, signedInAccount };

/** Tier cards and comparison columns, in the legacy order. */
export const CARD_PLANS = [PLANS.free, PLANS.premium, PLANS.business, PLANS.solo];

/** Card heading and one-line description, matching the legacy copy. */
export function planTitle(plan) {
  return plan.id === "business" ? "Business" : plan.name;
}
export function planDescription(plan) {
  if (plan.id === "free") return "For getting started.";
  if (plan.id === "premium") return "For growing teams.";
  if (plan.id === "solo") return "Every feature, for independents.";
  return "For larger organizations.";
}

/** Feature rows for one plan, using the same labels and inclusion rules as legacy plan-features.js. */
export function planFeatures(plan) {
  return [
    { name: "Projects", label: plan.projects === null ? "Unlimited projects" : `${plan.projects} projects total · owned & joined`, included: true },
    { name: "People", label: plan.perSeat ? "2–99 paid seats · 10% off at 11+" : plan.members === null ? "Unlimited people per project" : plan.members === 1 ? "One person" : `Up to ${plan.members} people per project`, included: true },
    { name: "Per note & imported file", label: `${plan.noteBytes / 1_000_000} MB per note & imported file`, included: true },
    { name: "Documents & tasks", label: "Documents, tasks & sprints", included: true },
    { name: "Project chats", label: "Project chats", included: plan.chats && plan.monthlyCents > 0 },
    { name: "Direct messages", label: "Direct messages", included: plan.directMessages },
    { name: "Send invitations", label: "Send project invitations", included: plan.invitations },
    { name: "Standalone group chats", label: "Standalone group chats", included: plan.standaloneGroups },
    { name: "Encrypted vault", label: "Encrypted vault with account 2FA", included: plan.vault },
    { name: "Cross-device sync", label: "Web & Android sync", included: plan.sync },
  ];
}

/** Comparison cell text: the first three rows show limits, the rest show included or not. */
export function comparisonCell(plan, rowIndex, feature) {
  if (rowIndex === 0) return plan.projects ?? "Unlimited";
  if (rowIndex === 1) return plan.perSeat ? "2–99 paid seats" : plan.members === null ? "Unlimited" : String(plan.members);
  if (rowIndex === 2) return `${plan.noteBytes / 1_000_000} MB`;
  return feature.included ? "Included" : "Not included";
}
