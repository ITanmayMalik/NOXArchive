/** Slows password guessing in this browser: five wrong passwords close the door for 5 minutes, the next five for 10,
 * and every five after that for 15. Kept per project on this device; a correct password clears it. */
const STEP = 5 * 60_000, LONGEST = 15 * 60_000, TRIES = 5;
const key = (id) => `nox.vault.attempts.${id}`;

function read(id, store) {
  try {
    const saved = JSON.parse(store.getItem(key(id)) || "null");
    return { failed: Number(saved?.failed) || 0, until: Number(saved?.until) || 0 };
  } catch { return { failed: 0, until: 0 }; }
}
/** @returns {number} Milliseconds still to wait, or 0. */
export function lockoutLeft(id, now = Date.now(), store = localStorage) {
  return Math.max(0, Math.min(LONGEST, read(id, store).until - now));
}
/** Records a wrong password. @returns {{wait:number,left:number}} Wait that just started, or tries left before one. */
export function recordWrongPassword(id, now = Date.now(), store = localStorage) {
  const failed = read(id, store).failed + 1;
  const wait = failed % TRIES ? 0 : Math.min(LONGEST, STEP * (failed / TRIES));
  store.setItem(key(id), JSON.stringify({ failed, until: wait ? now + wait : 0 }));
  return { wait, left: wait ? 0 : TRIES - (failed % TRIES) };
}
/** Forgets the wrong tries. */
export function clearWrongPasswords(id, store = localStorage) { store.removeItem(key(id)); }
/** @returns {string} 4:59 style time. */
export function clock(ms) { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
