/**
 * Version history for documents and sheets. Versions live on the note itself (note.versions), so they sync and
 * merge with the rest of the workspace. A version is {id, at, by, title} with {html}, {body} or, for a sheet, {sheet, rows}.
 * Comments are not versioned.
 */
const DAY = 86_400_000;
export const GAP = 10 * 60_000; // one automatic version per editing burst

/** Retention per plan. `bytes` is the history budget for the whole workspace: it is stored with everything else in the browser. */
// Guests have none: their work is kept only on their device. Paid history ends at 10 versions or 7 weeks, whichever is first.
const PAID = { count: 10, days: 49, bytes: 2_000_000 };
export const RETENTION = Object.freeze({
  guest: { count: 0, days: 0, bytes: 0 },
  free: { count: 3, days: Infinity, bytes: 1_000_000 },
  premium: PAID,
  business: PAID,
  solo: PAID,
});
export const retentionFor = (planId) => RETENTION[planId] || RETENTION.free;

const encoder = new TextEncoder();
const bytes = (version) => encoder.encode(JSON.stringify(version)).byteLength;
/** Oldest first; ties broken by id so two devices prune the same records. */
const byAge = (a, b) => a.at - b.at || (a.id < b.id ? -1 : 1);

const isSheet = (note) => !!note.sheet || note.kind === "sheet";
// The count of blank rows kept below a sheet's data is not content.
const sheetText = (note) => JSON.stringify([note.sheet, note.rows], (key, value) => (key === "nRows" ? undefined : value));
const content = (note) => (isSheet(note) ? { sheet: note.sheet, rows: note.rows || [] } : note.html ? { html: note.html } : { body: note.body || "" });
const sameContent = (version, note) => version.title === (note.title || "") && (isSheet(note) ? sheetText(version) === sheetText(note) : (version.html || "") === (note.html || "") && (note.html ? true : (version.body || "") === (note.body || "")));
const isEmpty = (note) => (isSheet(note) ? !(note.rows || []).some((row) => row.some(Boolean)) : !(note.html || note.body));

export const versionsOf = (note) => [...(note?.versions || [])].sort(byAge).reverse();

/** Whether enough time has passed since the newest version to keep another automatically. */
export const isDue = (note, now = Date.now()) => !(note.versions || []).some((v) => now - v.at < GAP);

/** Drops old versions: by age, then count per document, then the workspace budget (oldest first). `keep` is never dropped. */
export function prune(notes, rules, now = Date.now(), keep = "") {
  if (!rules.count) return; // no history on this plan: nothing is added, and nothing already on the device is erased
  for (const note of notes) {
    if (!note.versions?.length) continue;
    note.versions = note.versions.filter((v) => v.id === keep || now - v.at <= rules.days * DAY).sort(byAge).slice(-rules.count);
  }
  const all = notes.flatMap((note) => (note.versions || []).map((v) => ({ note, v, size: bytes(v) }))).sort((a, b) => byAge(a.v, b.v));
  let total = all.reduce((sum, item) => sum + item.size, 0);
  for (const item of all) {
    if (total <= rules.bytes) break;
    if (item.v.id === keep) continue;
    item.note.versions = item.note.versions.filter((v) => v !== item.v);
    total -= item.size;
  }
}

/**
 * Records `source` (the note, or an earlier state of it) as a version of notes[noteId], unless it is empty or
 * matches the newest version. @returns {object|null} The new version.
 */
export function addVersion(notes, noteId, source, { by = "You", planId = "free", now = Date.now(), id = crypto.randomUUID() } = {}) {
  const note = notes.find((n) => n.id === noteId);
  if (!note || isEmpty(source) || !retentionFor(planId).count) return null;
  const newest = versionsOf(note)[0];
  if (newest && sameContent(newest, source)) return null;
  const version = { id, at: now, by, title: source.title || "", ...content(source) };
  note.versions = [...(note.versions || []), version];
  prune(notes, retentionFor(planId), now, id);
  return version;
}

/** Plain text of saved markup, keeping line breaks between blocks. `parse` is injectable for tests. */
export function versionText(version, parse = (html) => new DOMParser().parseFromString(html, "text/html").body.textContent || "") {
  if (!version.html) return version.body || "";
  return parse(version.html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h[1-6]|li|blockquote|tr|pre)>/gi, "$&\n")).replace(/\n+$/, "");
}

/** Word-level difference as [{type:'same'|'added'|'removed', text}], or null when too large to compare. */
export function diffWords(before, after, limit = 4_000_000) {
  const a = String(before).split(/(\s+)/).filter(Boolean), b = String(after).split(/(\s+)/).filter(Boolean);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const x = a.slice(start, endA), y = b.slice(start, endB);
  if (x.length * y.length > limit) return null;
  const width = y.length + 1, table = new Uint32Array((x.length + 1) * width);
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      table[i * width + j] = x[i] === y[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  const out = [];
  const push = (type, text) => { const last = out.at(-1); if (last?.type === type) last.text += text; else if (text) out.push({ type, text }); };
  push("same", a.slice(0, start).join(""));
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { push("same", x[i]); i++; j++; }
    else if (i < x.length && (j >= y.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) push("removed", x[i++]);
    else push("added", y[j++]);
  }
  push("same", a.slice(endA).join(""));
  return out;
}
