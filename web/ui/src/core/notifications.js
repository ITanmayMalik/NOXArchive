import { create } from "zustand";
const KEY = "nox.notifications.v1", PAGE = 20, MAX_STORED = 500;
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (items) => { try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX_STORED))); } catch {} };
/** kind: commit | pull-request | issue | resolved | message | system. */
export const useNotifications = create((set, get) => ({
  items: read(), visible: PAGE, toasts: [],
  /** Adds a notification. `mine` events (made by the signed-in user) are stored but never pop up. */
  push({ kind = "system", title, body = "", href = "", mine = false }) {
    const item = { id: crypto.randomUUID(), kind, title: String(title).slice(0, 140), body: String(body).slice(0, 280), href, at: Date.now(), read: false };
    const items = [item, ...get().items].slice(0, MAX_STORED); write(items);
    set({ items, toasts: mine ? get().toasts : [...get().toasts, item].slice(-3) });
    return item;
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  markAllRead() { const items = get().items.map((n) => ({ ...n, read: true })); write(items); set({ items }); },
  clear() { write([]); set({ items: [], visible: PAGE }); },
  loadMore: () => set({ visible: get().visible + PAGE }),
  unread: () => get().items.filter((n) => !n.read).length,
}));
