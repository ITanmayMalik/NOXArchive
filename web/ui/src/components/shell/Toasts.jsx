import { Icon as Glyph } from "./ShellParts.jsx";
import { useEffect, useRef } from "react";
import { useNotifications } from "../../core/notifications.js";
import { getWorkspace, subscribe } from "../../core/workspace.js";
import { startEventWatchers } from "../../core/events/index.js";
import "../notifications/notifications.css";
const LIFETIME = 5000, FADE = 300;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** One pop-up: slides/fades in from the right, stays 5 seconds (paused while hovered or focused), fades out, with a close button. */
function Toast({ n }) {
  const dismiss = useNotifications((s) => s.dismissToast), root = useRef(null), left = useRef(LIFETIME), timer = useRef(0), began = useRef(0), closing = useRef(false);
  const close = () => {
    if (closing.current) return; closing.current = true; clearTimeout(timer.current);
    const el = root.current; if (!el || still() || !el.animate) { dismiss(n.id); return; }
    el.animate([{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: "translateX(24px)" }], { duration: FADE, easing: "ease-in", fill: "forwards" }).onfinish = () => dismiss(n.id);
  };
  const run = () => { if (closing.current) return; clearTimeout(timer.current); began.current = performance.now(); timer.current = setTimeout(close, left.current); };
  const pause = () => { if (closing.current) return; clearTimeout(timer.current); left.current = Math.max(800, left.current - (performance.now() - began.current)); };
  useEffect(() => {
    const el = root.current; if (el?.animate && !still()) el.animate([{ opacity: 0, transform: "translateX(32px)" }, { opacity: 1, transform: "translateX(0)" }], { duration: 320, easing: "cubic-bezier(.2,.7,.2,1)" });
    run(); return () => clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const href = n.href ? `#${n.href}` : "";
  const body = <><strong>{n.title}</strong>{n.body && <span>{n.body}</span>}</>;
  return (
    <div ref={root} role="status" className="nox-pop" onMouseEnter={pause} onMouseLeave={run} onFocus={pause} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) run(); }}>
      <div className="nox-pop-copy">{href ? <a href={href} onClick={close}>{body}</a> : body}</div>
      <button type="button" className="nox-pop-close" aria-label="Dismiss notification" onClick={close}><Glyph name="close" /></button>
    </div>
  );
}
/** Top-right pop-ups for changes made by other people (at most 3 stacked). Lives in the top layer so dialogs never cover it. */
export default function Toasts() {
  const toasts = useNotifications((s) => s.toasts), box = useRef(null);
  useEffect(() => startEventWatchers({ getWorkspace, subscribe }), []); // GitHub + chat events become notifications
  useEffect(() => { const el = box.current; if (!el?.showPopover) return; const open = el.matches(":popover-open"); if (toasts.length && !open) el.showPopover(); else if (!toasts.length && open) el.hidePopover(); }, [toasts.length]);
  return <div ref={box} popover="manual" className="nox-pops">{toasts.map((n) => <Toast key={n.id} n={n} />)}</div>;
}
