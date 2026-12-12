import { create } from "zustand";
import { getWorkspace, update } from "./workspace.js";
const KEY = "nox.theme.v1";
const read = () => { try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch {} return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const apply = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem(KEY, t); } catch {} };
let running = null; // the circle currently expanding, if any
export const useTheme = create((set) => ({
  theme: read(),
  /** Switches theme with a circle that grows from `origin` ({x,y} px). Pressing again mid-animation takes over immediately from the new point. */
  toggle(origin) { useTheme.getState().setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", origin); },
  /** Sets a specific theme; the circle grows from `origin`, so each control reveals the theme from where it was pressed. */
  setTheme(next, origin) {
    if (running) { running.skipTransition(); running = null; } // settle the previous switch so the next one starts from its result
    if (document.documentElement.dataset.theme === next && !running) return;
    const commit = () => { apply(next); set({ theme: next }); if (getWorkspace().theme !== next) update((d) => { d.theme = next; }); };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) return commit();
    const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const t = (running = document.startViewTransition(commit));
    t.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 650, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
    t.finished.finally(() => { if (running === t) running = null; });
  },
}));
apply(read());
