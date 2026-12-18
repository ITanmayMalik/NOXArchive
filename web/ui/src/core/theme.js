import { create } from "zustand";
import { getWorkspace, update } from "./workspace.js";
import { other, wantedTheme, waveTo, catchPressesDuringWave } from "./themeWave.js";

const KEY = "nox.theme.v1";
const read = () => { try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch {} return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const apply = (t) => { document.documentElement.dataset.theme = t; try { localStorage.setItem(KEY, t); } catch {} };

export const useTheme = create((set) => {
  const commit = (next) => { apply(next); set({ theme: next }); const w = getWorkspace(); if (w.theme !== next || w.webTheme !== next) update((d) => { d.theme = next; d.webTheme = next; }); };
  return {
    theme: read(),
    /** Flips relative to the latest press, even while earlier waves are still spreading. */
    toggle(origin) { useTheme.getState().setTheme(other(wantedTheme()), origin); },
    /** Sets a theme with a wave that grows from `origin` ({x,y} px). */
    setTheme(next, origin) { waveTo(next, origin, commit); },
  };
});

/** Applies the theme saved on the user's synced account without re-writing workspace state. */
export function syncThemeFromAccount(next) {
  if (next !== "light" && next !== "dark") return;
  apply(next);
  if (useTheme.getState().theme !== next) useTheme.setState({ theme: next });
}

catchPressesDuringWave("#theme-toggle, .account-theme-card", (hit, origin) => {
  if (hit.id === "theme-toggle") useTheme.getState().toggle(origin);
  else hit.querySelector("input")?.click(); // runs the normal Appearance flow, which starts the wave
});

apply(read());
