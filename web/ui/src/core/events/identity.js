import { signedInAccount, demoActive } from "../../../../dist/features/cloud/account-session.js";
/** Key that separates snapshots and seen-lists per signed-in account, guest and demo workspace. @returns {string} User key. */
export const userKey = () => signedInAccount()?.uid || (demoActive() ? "demo" : "guest");
/** Lower-case names that mean "the signed-in user", used to keep their own changes from popping up. @returns {string[]} Names. */
export function myNames() {
  const a = signedInAccount() || {}, out = ["you"];
  for (const v of [a.displayName, a.name, a.login, a.githubLogin, a.email, String(a.email || "").split("@")[0]]) if (v) out.push(String(v).toLowerCase());
  return out;
}
