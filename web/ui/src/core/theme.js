import { create } from "zustand";
const KEY = "nox.theme.v1";
const read = () => { try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch {} return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const apply = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem(KEY, t); } catch {} };
export const useTheme = create((set, get) => ({
  theme: read(),
  /** Switches theme with a circle that expands from `origin` ({x,y} in px), falling back to an instant swap. */
  toggle(origin) {
    const next = get().theme === "dark" ? "light" : "dark";
    const commit = () => { apply(next); set({ theme: next }); };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) return commit();
    const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(commit).ready.then(() =>
      document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::view-transition-new(root)" }));
  },
}));
apply(read());
