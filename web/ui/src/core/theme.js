import { create } from "zustand";
import { getWorkspace, update } from "./workspace.js";
const KEY = "nox.theme.v1";
const read = () => { try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch {} return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const apply = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem(KEY, t); } catch {} };
let running = null; // the circle currently expanding, if any
let target = null;  // the theme the latest press asked for (the DOM may lag behind it mid-switch)
export const useTheme = create((set) => ({
  theme: read(),
  /** Flips relative to the latest request, so rapid presses always alternate. */
  toggle(origin) { useTheme.getState().setTheme((target ?? document.documentElement.dataset.theme) === "dark" ? "light" : "dark", origin); },
  /** Sets a theme; the circle grows from `origin`. A new press settles the running circle at once and starts from the new point. */
  setTheme(next, origin) {
    const prev = running;
    if (prev) { prev.skipTransition(); running = null; }
    if (target === next && !prev) return;
    target = next;
    const commit = () => { apply(next); set({ theme: next }); if (getWorkspace().theme !== next) update((d) => { d.theme = next; }); };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) return commit();
    const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const begin = () => {
      const t = (running = document.startViewTransition(commit));
      t.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::view-transition-new(root)" })).catch(() => {});
      t.finished.finally(() => { if (running === t) running = null; });
    };
    if (prev) prev.updateCallbackDone.catch(() => {}).finally(begin); else begin();
  },
}));
apply(read()); target = read();
