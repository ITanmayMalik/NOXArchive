import { accountPlan, demoActive, signedInAccount } from "../../../../dist/features/cloud/account-session.js";
/** "guest" | "free" | "paid" | "demo": who upgrade messages are talking to. */
export function audience() {
  if (demoActive()) return "demo";
  if (!signedInAccount()) return "guest";
  const plan = accountPlan?.();
  const id = typeof plan === "string" ? plan : plan?.id;
  return !id || id === "free" || id === "guest" ? "free" : "paid";
}
