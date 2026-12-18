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

/** Canonical title for a project doc or spreadsheet matching the library view. */
export function docDisplayTitle(note) {
  return String(
    note?.title ||
      String(note?.body || "").split("\n").find((l) => l.trim()) ||
      (note?.kind === "sheet" ? "Untitled sheet" : "Untitled document"),
  )
    .slice(0, 120)
    .trim();
}

/** Collects document and spreadsheet descriptors scoped exclusively to `projectId`. */
export function projectDocRefs(notes, projectId) {
  if (!projectId || !Array.isArray(notes)) return [];
  const out = [];
  for (const note of notes) {
    if (!note || note.project !== projectId || !note.id) continue;
    const title = docDisplayTitle(note);
    if (!title) continue;
    out.push({
      id: note.id,
      title,
      kind: note.kind === "sheet" ? "sheet" : "doc",
      folder: String(note.folder || "").trim(),
    });
  }
  return out;
}

/** Builds a target URL that opens a doc or spreadsheet directly. */
export const docHref = (doc) =>
  doc.kind === "sheet" ? `/docs?sheet=${encodeURIComponent(doc.id)}` : `/docs?note=${encodeURIComponent(doc.id)}`;

const BEFORE_DOC_TRIGGER = /[\s([{"'“‘,:;]/;
const AFTER_DOC_TRIGGER = /[\s.,;:!?)\]}>"'”’]/;

/** Collects mentionable people for a channel, plus `@everyone` when `canEveryone` is enabled. */
export function mentionMembers(workspace, channel, { canEveryone = false, selfName = "" } = {}) {
  const out = [];
  const seen = new Set();
  const add = (rawName, handle = "", extra = {}) => {
    const name = String(rawName || "").trim();
    const h = String(handle || "").trim().replace(/^@/, "");
    const nKey = name.toLowerCase();
    const hKey = h.toLowerCase();
    if ((!nKey && !hKey) || (nKey && seen.has(nKey)) || (hKey && seen.has(hKey))) return;
    if (nKey) seen.add(nKey);
    if (hKey) seen.add(hKey);
    out.push({ id: extra.id || hKey || nKey, name: name || h, handle: h, ...extra });
  };
  const project = (workspace?.projects || []).find((p) => p.id === channel);
  const group = (workspace?.groupChats || []).find((g) => g.id === channel);
  const direct = (workspace?.directs || []).find((d) => d.id === channel);
  if (project) {
    for (const cm of project.cloudMembers || []) add(cm?.name || cm?.username, cm?.username || "");
    for (const m of project.members || []) add(m);
  }
  if (group) {
    for (const m of group.members || []) add(typeof m === "string" ? m : m?.name || m?.username, m?.username || "");
  }
  if (direct) add(direct.name || direct.title || direct.username, direct.username || "");
  if (selfName) {
    // Allow keeping self out or included? Let's keep others first; if someone wants @themselves it's optional, usually filter out literal "You"
  }
  const filtered = out.filter((m) => m.name !== "You" && m.name !== "Unassigned" && m.name !== selfName);
  if (canEveryone) {
    filtered.push({ id: "everyone", name: "everyone", handle: "everyone", isEveryone: true });
  }
  return filtered;
}

/** Collects lowercase names and handles that refer to the signed-in / local user. */
export function selfMentionNames(workspace, account = null) {
  const names = [
    workspace?.profile?.displayName,
    account?.username,
    account?.displayName,
  ]
    .map((v) => String(v || "").trim().toLowerCase().replace(/^@/, ""))
    .filter((v) => v && v !== "you");
  return [...new Set(names)];
}

/** True when `text` contains an explicit `@everyone` mention trigger. */
export function hasEveryoneMention(text) {
  const s = String(text ?? "");
  for (const m of s.matchAll(/@everyone(?![\w])/gi)) {
    if (m.index === 0 || BEFORE_DOC_TRIGGER.test(s[m.index - 1])) return true;
  }
  return false;
}

/** True when `text` mentions one of `selfNames` (or `@everyone` when `allowEveryone`). */
export function messageMentionsUser(text, selfNames = [], { allowEveryone = false } = {}) {
  const s = String(text ?? "");
  if (!s.includes("@")) return false;
  if (allowEveryone && hasEveryoneMention(s)) return true;
  const targets = (Array.isArray(selfNames) ? selfNames : [selfNames])
    .map((v) => String(v || "").trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  if (!targets.length) return false;
  const lower = s.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "@" || (i > 0 && !BEFORE_DOC_TRIGGER.test(s[i - 1]))) continue;
    for (const key of targets) {
      if (i + 1 + key.length > s.length) continue;
      if (!lower.startsWith(key, i + 1)) continue;
      const end = i + 1 + key.length;
      if (end < s.length && !AFTER_DOC_TRIGGER.test(s[end])) continue;
      return true;
    }
  }
  return false;
}

/** Detects an active `@` mention query at the cursor on the current line. */
export function atMentionQuery(text, cursor) {
  if (typeof text !== "string" || typeof cursor !== "number" || cursor < 1) return null;
  for (let i = cursor - 1; i >= 0 && cursor - i <= 42; i--) {
    const ch = text[i];
    if (ch === "\n" || ch === "\r") return null;
    if (ch === "@" && (i === 0 || BEFORE_DOC_TRIGGER.test(text[i - 1]))) {
      const query = text.slice(i + 1, cursor);
      if (query.startsWith(" ")) return null;
      return { trigger: "@", start: i, end: cursor, query };
    }
  }
  return null;
}

/** Filters mention candidates with prefix matches first. */
export function filterMentions(members = [], query = "") {
  if (!Array.isArray(members) || !members.length) return [];
  const q = String(query || "").trim().toLowerCase().replace(/^@/, "");
  if (!q) return members.slice(0, 8);
  const prefix = [], contains = [];
  for (const m of members) {
    const name = String(m.name || "").toLowerCase();
    const handle = String(m.handle || "").toLowerCase();
    if (name.startsWith(q) || handle.startsWith(q)) prefix.push(m);
    else if (name.includes(q) || handle.includes(q)) contains.push(m);
  }
  return [...prefix, ...contains].slice(0, 8);
}

/** Splits plain text segments into `@mention` tokens and text when `mentionOpts` is supplied. */
function splitMentionParts(parts, { mentionPeople = [], selfNames = [], allowEveryone = false } = {}) {
  const selfSet = new Set((selfNames || []).map((v) => String(v || "").trim().toLowerCase().replace(/^@/, "")).filter(Boolean));
  const entries = [];
  const seen = new Set();
  const addKey = (rawKey, isEveryone = false) => {
    const k = String(rawKey || "").trim().toLowerCase().replace(/^@/, "");
    if (!k || seen.has(k)) return;
    seen.add(k);
    entries.push({ key: k, len: k.length, isSelf: selfSet.has(k), isEveryone });
  };
  if (allowEveryone) addKey("everyone", true);
  for (const k of selfSet) addKey(k, false);
  for (const m of mentionPeople || []) {
    if (m?.isEveryone && !allowEveryone) continue;
    if (m?.handle) addKey(m.handle, !!m.isEveryone);
    if (m?.name) addKey(m.name, !!m.isEveryone);
  }
  entries.sort((a, b) => b.len - a.len);
  const out = [];
  for (const part of parts) {
    if (part.href || part.doc || !part.text?.includes("@")) { out.push(part); continue; }
    const s = part.text, lower = s.toLowerCase();
    let last = 0, i = 0;
    while (i < s.length) {
      if (s[i] === "@" && (i === 0 || BEFORE_DOC_TRIGGER.test(s[i - 1]))) {
        let matched = null;
        for (const entry of entries) {
          if (i + 1 + entry.len > s.length) continue;
          if (!lower.startsWith(entry.key, i + 1)) continue;
          const end = i + 1 + entry.len;
          if (end < s.length && !AFTER_DOC_TRIGGER.test(s[end])) continue;
          matched = { end, isSelf: entry.isSelf || entry.isEveryone, isEveryone: entry.isEveryone };
          break;
        }
        if (!matched) {
          const fallback = /^@([a-z0-9_.-]{2,32})/i.exec(s.slice(i));
          if (fallback) {
            const end = i + fallback[0].length;
            const k = fallback[1].toLowerCase();
            if (end === s.length || AFTER_DOC_TRIGGER.test(s[end])) {
              matched = { end, isSelf: selfSet.has(k) || (allowEveryone && k === "everyone"), isEveryone: k === "everyone" };
            }
          }
        }
        if (matched) {
          if (i > last) out.push({ text: s.slice(last, i) });
          out.push({ text: s.slice(i, matched.end), mention: { raw: s.slice(i, matched.end), isSelf: matched.isSelf, isEveryone: matched.isEveryone } });
          last = i = matched.end;
          continue;
        }
      }
      i++;
    }
    if (last < s.length) out.push({ text: s.slice(last) });
  }
  return out;
}

/** Splits a message into text, http(s) URLs, project-scoped `#doc` embeds, and `@mention` chips. */
export function messageParts(text, projectDocs = [], mentionOpts = null) {
  const base = linkParts(text);
  const withDocs = (() => {
    if (!Array.isArray(projectDocs) || !projectDocs.length) return base;
    const entries = [];
    const seen = new Set();
    for (const doc of projectDocs) {
      if (doc.folder) {
        const pathKey = `${doc.folder}/${doc.title}`.toLowerCase();
        if (!seen.has(pathKey)) { seen.add(pathKey); entries.push({ key: pathKey, len: pathKey.length, doc }); }
      }
      const titleKey = doc.title.toLowerCase();
      if (!seen.has(titleKey)) { seen.add(titleKey); entries.push({ key: titleKey, len: titleKey.length, doc }); }
    }
    entries.sort((a, b) => b.len - a.len);
    const out = [];
    for (const part of base) {
      if (part.href) { out.push(part); continue; }
      const s = part.text, lower = s.toLowerCase();
      let last = 0, i = 0;
      while (i < s.length) {
        const ch = s[i];
        if ((ch === "#" || ch === "/") && (i === 0 || BEFORE_DOC_TRIGGER.test(s[i - 1]))) {
          let matched = null;
          for (const entry of entries) {
            if (i + 1 + entry.len > s.length) continue;
            if (!lower.startsWith(entry.key, i + 1)) continue;
            const end = i + 1 + entry.len;
            if (end < s.length && !AFTER_DOC_TRIGGER.test(s[end])) continue;
            matched = { doc: entry.doc, end };
            break;
          }
          if (matched) {
            if (i > last) out.push({ text: s.slice(last, i) });
            out.push({ text: s.slice(i, matched.end), doc: { ...matched.doc, href: docHref(matched.doc) } });
            last = i = matched.end;
            continue;
          }
        }
        i++;
      }
      if (last < s.length) out.push({ text: s.slice(last) });
    }
    return out;
  })();
  return mentionOpts ? splitMentionParts(withDocs, mentionOpts) : withDocs;
}

/** Detects an active `#` or `/` document mention query at the cursor on the current line. */
export function docMentionQuery(text, cursor) {
  if (typeof text !== "string" || typeof cursor !== "number" || cursor < 1) return null;
  for (let i = cursor - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === "\n" || ch === "\r") return null;
    if ((ch === "#" || ch === "/") && (i === 0 || BEFORE_DOC_TRIGGER.test(text[i - 1]))) {
      const query = text.slice(i + 1, cursor);
      if (query.startsWith(" ")) return null;
      return { trigger: ch, start: i, end: cursor, query };
    }
  }
  return null;
}

/** Filters project docs/sheets for autocomplete without matching trailing spaces after inserted titles. */
export function filterProjectDocs(projectDocs, query = "") {
  if (!Array.isArray(projectDocs) || !projectDocs.length) return [];
  const q = String(query || "").toLowerCase();
  if (!q) return projectDocs.slice(0, 8);
  const exactPrefix = [], contains = [];
  for (const doc of projectDocs) {
    const t = doc.title.toLowerCase();
    const p = doc.folder ? `${doc.folder}/${doc.title}`.toLowerCase() : t;
    if (t.startsWith(q) || p.startsWith(q)) exactPrefix.push(doc);
    else if (t.includes(q) || p.includes(q) || (doc.folder && doc.folder.toLowerCase().includes(q))) contains.push(doc);
  }
  return [...exactPrefix, ...contains].slice(0, 8);
}
