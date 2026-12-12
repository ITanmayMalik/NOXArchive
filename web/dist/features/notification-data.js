/** Framework-free notification feed: persistence, dedupe, paging and repository diffing. Shared by the legacy bell panel and the React store. */
export const PAGE = 20, MAX_STORED = 500;
const KEY = "nox.notifications.v1", SEEN_KEY = "nox.notifications.seen.v1", SNAP_KEY = "nox.notify.snapshots.v1", MAX_SEEN = 2000, MAX_COMMITS = 1000;
const listeners = new Set();

const load = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
const emit = () => listeners.forEach((l) => { try { l(); } catch { /* a bad listener must not break the others */ } });

/** Reads stored notifications, newest first. @returns {Array<object>} Items. */
export function readNotifications() { const v = load(KEY, []); return Array.isArray(v) ? v : []; }
const write = (items) => { save(KEY, items.slice(0, MAX_STORED)); emit(); };

/** Subscribes to any change (this tab or another). @param {Function} fn Listener. @returns {Function} Unsubscribe. */
export function onNotificationsChange(fn) {
  listeners.add(fn);
  const storage = (e) => { if (e.key === KEY || e.key === null) fn(); };
  if (typeof addEventListener === "function") addEventListener("storage", storage);
  return () => { listeners.delete(fn); if (typeof removeEventListener === "function") removeEventListener("storage", storage); };
}

/** Adds one notification unless its event id was already seen (so reloads never re-notify). @param {object} input kind,title,body,href,id,at,actor,mine. @returns {object|null} The stored item, or null for a duplicate. */
export function addNotification({ id, kind = "system", title, body = "", href = "", at = Date.now(), actor = "", mine = false }) {
  const key = id || crypto.randomUUID(), seen = load(SEEN_KEY, []), seenSet = new Set(Array.isArray(seen) ? seen : []);
  if (seenSet.has(key)) return null;
  const item = { id: key, kind, title: String(title).slice(0, 140), body: String(body).slice(0, 280), href, at, actor, read: !!mine };
  save(SEEN_KEY, [...seenSet, key].slice(-MAX_SEEN));
  write([item, ...readNotifications()].sort((a, b) => b.at - a.at));
  return item;
}
/** Marks every notification read. */
export function markAllRead() { const items = readNotifications(); if (items.some((n) => !n.read)) write(items.map((n) => ({ ...n, read: true }))); }
/** Marks one notification read. @param {string} id Event id. */
export function markRead(id) { const items = readNotifications(); if (items.some((n) => n.id === id && !n.read)) write(items.map((n) => (n.id === id ? { ...n, read: true } : n))); }
/** Removes all notifications (their ids stay "seen", so they do not come back). */
export function clearNotifications() { write([]); }
/** Counts unread notifications. @param {Array<object>} items Items. @returns {number} Unread. */
export const unreadCount = (items = readNotifications()) => items.filter((n) => !n.read).length;
/** Newest-first slice shown in the panel: 20 at a time. @param {Array<object>} items Items. @param {number} visible Currently visible count. @returns {{shown:Array<object>,left:number}} Page. */
export function pageOf(items, visible = PAGE) { const sorted = [...items].sort((a, b) => b.at - a.at); return { shown: sorted.slice(0, visible), left: Math.max(0, sorted.length - visible) }; }
/** Shortens chat text for a notification body. @param {string} text Message text. @param {number} max Length cap. @returns {string} Preview. */
export const preview = (text, max = 140) => { const t = String(text ?? "").replace(/\s+/g, " ").trim(); return t.length > max ? t.slice(0, max - 1) + "…" : t; };

/* ---- GitHub: per user and project snapshots ---- */
/** Reduces a repository to what diffing needs. @param {object} data Repository snapshot. @param {number} first First visit time. @returns {object} Snapshot. */
export function snapshotOf(data, first = Date.now()) {
  return { first, commits: (data.commits || []).map((c) => c.sha).slice(-MAX_COMMITS), pulls: Object.fromEntries((data.pulls || []).map((p) => [p.number, p.state])), issues: Object.fromEntries((data.issues || []).map((i) => [i.number, i.state])) };
}
/** Reads the last-seen snapshot. @param {string} user User key. @param {string} projectId Project id. @returns {object|null} Snapshot. */
export function readSnapshot(user, projectId) { return load(SNAP_KEY, {})?.[user]?.[projectId] || null; }
/** Stores the last-seen snapshot. */
export function writeSnapshot(user, projectId, snapshot) { const all = load(SNAP_KEY, {}) || {}; (all[user] ||= {})[projectId] = snapshot; save(SNAP_KEY, all); }

/** Compares a repository with the last-seen snapshot. First sight yields no events, only a snapshot. Events older than the first visit are ignored. @param {object|null} prev Previous snapshot. @param {object} data Repository. @param {object} ctx {projectId, projectName, me:string[], now}. @returns {{snapshot:object, events:Array<object>}} Result, events oldest first. */
export function diffRepository(prev, data, { projectId, projectName = "", me = [], now = Date.now() }) {
  if (!prev) return { snapshot: snapshotOf(data, now), events: [] };
  const mine = (...names) => names.some((n) => n && me.includes(String(n).toLowerCase())), after = (t) => !Number.isFinite(t) || t >= prev.first;
  const where = projectName ? ` · ${projectName}` : "", base = `/project/${projectId}/development`, events = [];
  const add = (e) => events.push({ at: now, ...e });
  const known = new Set(prev.commits);
  for (const c of [...(data.commits || [])].sort((a, b) => a.date - b.date)) {
    if (known.has(c.sha) || c.merge || !after(c.date)) continue;
    add({ id: `gh:${projectId}:commit:${c.sha}`, kind: "commit", title: `${c.author.name} pushed a commit`, body: `${c.message}${where}`, href: `${base}/commits`, actor: c.author.name, mine: mine(c.author.login, c.author.name) });
  }
  for (const p of data.pulls || []) {
    const was = prev.pulls[p.number];
    if (was === p.state || !after(p.updated)) continue;
    const verb = was === undefined && p.state === "open" ? "opened" : p.state === "open" ? "reopened" : p.state, stamp = was === undefined && p.state === "open" ? "" : `:${p.updated ?? ""}`;
    add({ id: `gh:${projectId}:pr:${p.number}:${p.state}${stamp}`, kind: "pull-request", title: `Pull request #${p.number} ${verb}`, body: `${p.title} · ${p.author}${where}`, href: `${base}/pulls`, actor: p.author, mine: mine(p.author) });
  }
  for (const i of data.issues || []) {
    const was = prev.issues[i.number];
    if (was === i.state || !after(i.updated)) continue;
    const resolved = i.state === "closed", stamp = was === undefined && !resolved ? "" : `:${i.updated ?? ""}`;
    add({ id: `gh:${projectId}:issue:${i.number}:${i.state}${stamp}`, kind: resolved ? "resolved" : "issue", title: `Issue #${i.number} ${resolved ? "resolved" : was === undefined ? "opened" : "reopened"}`, body: `${i.title} · ${i.author}${where}`, href: `${base}/issues`, actor: i.author, mine: mine(i.author) });
  }
  events.forEach((e, n) => { e.at = now + n; });
  return { snapshot: { ...snapshotOf(data, prev.first) }, events };
}
