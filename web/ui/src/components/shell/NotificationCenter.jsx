import { useState } from "react";
import { Link } from "react-router-dom";
import { useNotifications } from "../../core/notifications.js";
const label = { commit: "Commit", "pull-request": "Pull request", issue: "Issue", resolved: "Resolved", message: "Message", mention: "Mention", reminder: "Reminder", system: "Update" };
/** Bell button plus panel: newest first, 20 at a time with "Load more", and Clear all. */
export default function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const { items, visible, loadMore, clear, markAllRead } = useNotifications();
  const unread = items.filter((n) => !n.read).length;
  return (
    <div className="relative">
      <button aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} className="relative rounded-lg px-3 py-2 hover:bg-wash focus-visible:outline-2 focus-visible:outline-accent" onClick={() => { setOpen(!open); if (!open) markAllRead(); }}>
        🔔{unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs text-on-accent">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <section aria-label="Notifications" className="absolute left-0 top-full z-40 mt-2 flex h-[min(28rem,70dvh)] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-xl border border-line bg-surface shadow-xl">
          <header className="flex items-center justify-between border-b border-line p-3"><h2 className="text-sm font-semibold">Notifications</h2>
            <button className="text-xs text-accent underline disabled:opacity-40" disabled={!items.length} onClick={clear}>Clear all</button></header>
          <ul className="flex-1 overflow-auto">
            {items.slice(0, visible).map((n) => (
              <li key={n.id} className="border-b border-line p-3 last:border-0">
                <p className="text-xs text-muted">{label[n.kind] || "Update"} · {new Date(n.at).toLocaleString()}</p>
                {n.href ? <Link to={n.href} onClick={() => setOpen(false)} className="text-sm font-medium hover:underline">{n.title}</Link> : <p className="text-sm font-medium">{n.title}</p>}
                {n.body && <p className="text-xs text-muted">{n.body}</p>}
              </li>))}
            {!items.length && <li className="p-6 text-center text-sm text-muted">You're all caught up.</li>}
            {items.length > visible && <li className="p-3"><button className="w-full rounded-lg border border-line py-2 text-sm hover:bg-wash" onClick={loadMore}>Load more ({items.length - visible} left)</button></li>}
          </ul>
        </section>)}
    </div>);
}
