import { create } from "zustand";
import { PAGE, addNotification, readNotifications, markAllRead, markRead, clearNotifications, onNotificationsChange } from "../../../dist/features/notification-data.js";
/** Mirror of the shared, localStorage-backed feed (dist/features/notification-data.js) for React. kind: commit | pull-request | issue | resolved | message | system. */
export const useNotifications = create((set, get) => ({
  items: readNotifications(), visible: PAGE, toasts: [],
  /** Adds a notification, deduped by `id`. `mine` events (made by the signed-in user) are stored read and never pop up. @returns {object|null} The item, or null for a duplicate. */
  push({ kind = "system", title, body = "", href = "", mine = false, id, at, actor = "" }) {
    const item = addNotification({ id, kind, title, body, href, at, actor, mine });
    if (!item) return null;
    set({ items: readNotifications(), toasts: mine ? get().toasts : [...get().toasts, item].slice(-3) });
    return item;
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  markAllRead() { markAllRead(); set({ items: readNotifications() }); },
  markRead(id) { markRead(id); set({ items: readNotifications() }); },
  clear() { clearNotifications(); set({ items: [], visible: PAGE }); },
  loadMore: () => set({ visible: get().visible + PAGE }),
  unread: () => get().items.filter((n) => !n.read).length,
}));
// Changes made by the legacy bell panel (read, clear) or another tab show up here too.
onNotificationsChange(() => { const items = readNotifications(); useNotifications.setState({ items, ...(items.length ? {} : { visible: PAGE }) }); });
