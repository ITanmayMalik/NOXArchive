// Pure, framework-free helpers for the Chats page (selection, swipe, windowing, links). Unit tested.
export const SWIPE_THRESHOLD = 64;
export const LONG_PRESS_MS = 450;
export const WINDOW_LIMIT = 200;
export const WINDOW_STEP = 100;
export const MAX_LENGTH = 4000;

/** Adds the id when absent, removes it when present; never mutates the input. */
export const toggleId = (ids, id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
/** Keeps only ids that still exist in the visible messages. */
export function pruneSelection(ids, messages) { const live = new Set(messages.map((m) => m.id)); return ids.filter((id) => live.has(id)); }
/** Marks the selected messages hidden for the current user. Unrelated messages are kept untouched. */
export function hideMessages(messages, ids) {
  const set = new Set(ids);
  return messages.map((m) => (set.has(m.id) ? { ...m, hiddenForYou: true, pinnedByYou: false, starredByYou: false } : m));
}
/** Label for the selection top bar. */
export const selectionLabel = (n) => `${n} selected`;
/** Horizontal swipe distance, clamped to rightward travel only (0..max). */
export const swipeOffset = (dx, max = 96) => Math.max(0, Math.min(max, dx));
/** True when a swipe has passed the reply threshold. */
export const swipeTriggers = (dx) => dx >= SWIPE_THRESHOLD;
/** Only delivered/sent (not unsent, not saving) messages can be swiped to reply. */
export const canSwipeReply = (m, pending = false) => !!m && !m.unsentAt && !m.hiddenForYou && !pending;
/** Windowed slice: returns the index to start rendering from. */
export function windowStart(total, limit = WINDOW_LIMIT) { return total > WINDOW_LIMIT ? Math.max(0, total - limit) : 0; }
/** Stable, cheap signature so memoised rows re-render only when their visible content changes. */
export const messageSig = (m) => JSON.stringify([m.id, m.body, m.sender, m.time, m.editedAt, m.unsentAt, m.localReadAt, m.reactions, m.replyTo, m.forwardedFrom, m.cloud, m.readBy, m.pending, m.serverSaved, m.starredByYou, m.pinnedByYou, !!m.photo, !!m.image]);

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
/** Splits text into text and link parts. Only http(s) URLs become links. */
export function linkParts(text) {
  const out = []; let last = 0; const s = String(text ?? "");
  for (const m of s.matchAll(URL_RE)) {
    const raw = m[0].replace(/[.,;:!?)\]]+$/, "");
    let href = null; try { const u = new URL(raw); if (u.protocol === "http:" || u.protocol === "https:") href = u.href; } catch { /* not a URL */ }
    if (!href) continue;
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: raw, href }); last = m.index + raw.length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
/** Splits plain text on a literal, case-insensitive query: odd indexes are matches. */
export function markParts(text, query) {
  if (!query) return [String(text)];
  const q = String(query).slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return String(text).split(new RegExp(`(${q})`, "giu"));
}
