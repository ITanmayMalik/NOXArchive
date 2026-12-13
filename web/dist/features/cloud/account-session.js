let account = null;
let phase = "guest";
let plan = "free";

/** Returns only the current verified in-memory account, never a storage-provided grant. @returns {object|null} Public account identity. */
export function signedInAccount() {
  return account;
}
/** Changes the active storage owner after the previous editor has been flushed. @param {object|null} value Verified Firebase identity. */
export function setAccountSession(value) {
  const changed = account?.uid !== value?.uid;
  account = value ? Object.freeze({ ...value }) : null;
  if (changed) {
    plan = "free";
    phase = value ? "connecting" : "guest";
  }
}
/** Applies a server-read billing grant. @param {string} value Server plan ID. */
export function setAccountPlan(value) {
  plan = ["premium", "business", "solo"].includes(value) ? value : "free";
}
/** Resolves the effective verified identity tier. @returns {string} Plan ID. */
export function accountPlan() {
  return account ? plan : demoActive() ? "solo" : "guest";
}
/** Reports the local-only demo flag; it never applies to a signed-in account and grants nothing server-side. @returns {boolean} Whether demo mode is on. */
export function demoActive() {
  if (account) return false;
  try { return localStorage.getItem("nox.demo.v1") === "1"; } catch { return false; }
}
/** Publishes a non-sensitive sync state. @param {string} value Current phase. */
export function setSyncPhase(value) {
  phase = value;
}
/** Reads the non-sensitive sync state. @returns {string} Phase. */
export function syncPhase() {
  return phase;
}
/** Keeps every account cache separate from guests and other accounts. @returns {string} Scoped local-storage key. */
export function workspaceStorageKey() {
  return account
    ? `bulletin.account.${encodeURIComponent(account.uid)}.v1`
    : "bulletin.workspace.v1";
}
