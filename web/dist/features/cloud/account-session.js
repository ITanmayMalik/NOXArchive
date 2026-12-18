let account = null;
let phase = "guest";
let plan = "free";
let planRead = false;

const HINT = "nox.account.signed-in";
const CACHE = "nox.account.cache.v1";
/** Whether this browser was signed in last time. A display hint only; it grants nothing. */
export function rememberedSignIn() {
  try { return localStorage.getItem(HINT) === "1" || !!rememberedAccount(); } catch { return false; }
}
/** Reads non-secret display metadata for instant chrome paint across refreshes. @returns {object|null} Cached identity summary. */
export function rememberedAccount() {
  try {
    const raw = localStorage.getItem(CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.uid === "string" && parsed.uid ? parsed : null;
  } catch { return null; }
}
/** Stores or clears non-secret display metadata for the signed-in browser session. @param {object|null} value Summary or null. */
export function rememberAccount(value) {
  try {
    if (value?.uid) {
      localStorage.setItem(CACHE, JSON.stringify({
        uid: value.uid,
        email: value.email || "",
        username: value.username || "",
        planName: value.planName || "Free",
      }));
      localStorage.setItem(HINT, "1");
    } else {
      localStorage.removeItem(CACHE);
      localStorage.removeItem(HINT);
    }
  } catch { /* private browsing */ }
}
/** Records or clears that hint. */
export function rememberSignIn(on) {
  try {
    if (on) localStorage.setItem(HINT, "1");
    else { localStorage.removeItem(HINT); localStorage.removeItem(CACHE); }
  } catch { /* private browsing */ }
}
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
    planRead = false;
    phase = value ? "connecting" : "guest";
  }
}
/** Applies a server-read billing grant. @param {string} value Server plan ID. @param {boolean} sure False when billing could not be read. */
export function setAccountPlan(value, sure = true) {
  planRead = sure;
  plan = ["premium", "business", "solo"].includes(value) ? value : "free";
}
/** Resolves the effective verified identity tier. @returns {string} Plan ID. */
export function accountPlan() {
  return account ? plan : demoActive() ? "solo" : "guest";
}
/** False while a signed-in account's plan is still unknown, so nothing is trimmed to a smaller plan's limits. */
export function planConfirmed() {
  return !account || planRead;
}
/** The demo workspace was removed; kept so the places that ask still get an answer. @returns {boolean} Always false. */
export function demoActive() {
  return false;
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
  const uid = account?.uid || rememberedAccount()?.uid;
  return uid
    ? `bulletin.account.${encodeURIComponent(uid)}.v1`
    : "bulletin.workspace.v1";
}
