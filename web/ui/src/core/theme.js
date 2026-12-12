import { create } from "zustand";
import { getWorkspace, update } from "./workspace.js";

const KEY = "nox.theme.v1";
const DURATION = 650;
const read = () => { try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch {} return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const apply = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem(KEY, t); } catch {} };
const other = (t) => (t === "dark" ? "light" : "dark");

/* Waves: one view transition holds the old theme as a picture underneath and the new theme live on top.
   Every press adds a circle, and the top layer is masked by the XOR of all circles, so each press
   starts a new wave that paints the other theme over whatever is still spreading. */
let run = null; // { base, waves: [{x, y, r, start}] } while waves are spreading
const wanted = () => (run ? (run.waves.length % 2 ? other(run.base) : run.base) : document.documentElement.dataset.theme);

const ease = (t) => 1 - (1 - t) ** 3;
const maskFor = (waves, now) => waves.map((w) => {
  const r = w.r * ease(Math.min(1, Math.max(0, (now - w.start) / DURATION)));
  return r < 0.5 ? "linear-gradient(transparent,transparent)" : `radial-gradient(circle at ${w.x}px ${w.y}px,#000 ${r}px,transparent ${r + 1}px)`;
}).join(",");

export const useTheme = create((set) => {
  const commit = (next) => { apply(next); set({ theme: next }); if (getWorkspace().theme !== next) update((d) => { d.theme = next; }); };
  return {
    theme: read(),
    /** Flips relative to the latest press, even while earlier waves are still spreading. */
    toggle(origin) { useTheme.getState().setTheme(other(wanted()), origin); },
    /** Sets a theme with a wave that grows from `origin` ({x,y} px). */
    setTheme(next, origin) {
      if (wanted() === next) return;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || reduce) return commit(next);
      const x = origin?.x ?? innerWidth / 2, y = origin?.y ?? innerHeight / 2;
      const wave = { x, y, r: Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)), start: performance.now() };
      if (run) { run.waves.push(wave); return; }
      const current = (run = { base: document.documentElement.dataset.theme, waves: [wave] });
      const root = document.documentElement;
      root.classList.add("theme-waving");
      root.style.setProperty("--wave-mask", "linear-gradient(transparent,transparent)");
      const t = document.startViewTransition(() => commit(next));
      const end = () => { if (run === current) run = null; root.classList.remove("theme-waving"); root.style.removeProperty("--wave-mask"); };
      t.ready.then(() => {
        const wait = performance.now() - current.waves[0].start; // time spent capturing, so the first wave starts at 0
        current.waves.forEach((w) => { w.start += wait; });
        const frame = (now) => {
          root.style.setProperty("--wave-mask", maskFor(current.waves, now));
          if (current.waves.some((w) => now - w.start < DURATION)) return requestAnimationFrame(frame);
          // All waves have covered the screen: settle on the theme they add up to, then drop the picture.
          const final = current.waves.length % 2 ? other(current.base) : current.base;
          run = null;
          commit(final);
          requestAnimationFrame(() => t.skipTransition());
        };
        requestAnimationFrame(frame);
      }).catch(() => { const final = wanted(); run = null; commit(final); });
      t.finished.finally(() => { if (run === current || !run) end(); });
    },
  };
});

/* While a transition runs the page under it cannot be clicked (the click lands outside the control),
   so presses on the theme button and the Appearance cards are matched by position. */
addEventListener("click", (e) => {
  if (!run || e.target.closest?.("#theme-toggle, .account-theme-card")) return;
  const hit = [...document.querySelectorAll("#theme-toggle, .account-theme-card")].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (!hit) return;
  e.stopPropagation();
  if (hit.id === "theme-toggle") useTheme.getState().toggle({ x: e.clientX, y: e.clientY });
  else hit.querySelector("input")?.click(); // runs the normal Appearance flow, which starts the wave
}, true);

apply(read());
