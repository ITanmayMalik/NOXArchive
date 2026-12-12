import { useEffect } from "react";
import { useNotifications } from "../../core/notifications.js";
const LIFETIME = 5000;
function Toast({ n }) {
  const dismiss = useNotifications((s) => s.dismissToast);
  useEffect(() => { const t = setTimeout(() => dismiss(n.id), LIFETIME); return () => clearTimeout(t); }, [n.id, dismiss]);
  return (
    <div role="status" className="nox-toast pointer-events-auto flex w-[min(22rem,calc(100vw-2rem))] items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg">
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{n.title}</p>{n.body && <p className="line-clamp-2 text-xs text-muted">{n.body}</p>}</div>
      <button aria-label="Dismiss notification" className="rounded-md px-2 text-lg leading-none text-muted hover:bg-wash focus-visible:outline-2 focus-visible:outline-accent" onClick={() => dismiss(n.id)}>×</button>
    </div>
  );
}
/** Top-right pop-ups for changes made by other people; each fades out after 5 seconds or on ×. */
export default function Toasts() {
  const toasts = useNotifications((s) => s.toasts);
  return <div aria-live="polite" className="pointer-events-none fixed right-4 top-4 z-50 flex flex-col gap-2">{toasts.map((n) => <Toast key={n.id} n={n} />)}</div>;
}
