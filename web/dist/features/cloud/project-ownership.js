import { signedInAccount } from "./account-session.js";

/** Uses the account-private workspace boundary rather than a mutable display name to recognize ownership. @param {object|undefined} project Local or joined project. @returns {boolean} Whether this client may offer private-project management. */
export function canManageLocalProject(project) {
  if (!project || project.cloudChatOnly) return false;
  return !!signedInAccount() || (project.owner || "You") === "You";
}
