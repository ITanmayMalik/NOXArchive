// Theme button and selection animation for the policy pages, matching the workspace.
import { startSelectionMotion } from "./selection-motion.js";
import { other, wantedTheme, waveTo, catchPressesDuringWave } from "./theme-wave.js";

const KEY = "nox.theme.v1";
const root = document.documentElement;
const toggle = document.querySelector("#legal-theme-toggle");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function show(theme) {
  root.dataset.theme = theme;
  const dark = theme === "dark";
  toggle.hidden = false;
  toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  toggle.querySelector("span").textContent = dark ? "Light mode" : "Dark mode";
  toggle.querySelector("svg").innerHTML = dark
    ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
    : '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4a8.5 8.5 0 1 0 11.5 11.5Z"/>';
}

// The same interruptible wave as the workspace.
const commit = (next) => { show(next); try { localStorage.setItem(KEY, next); } catch {} };
const press = (origin) => waveTo(other(wantedTheme()), origin, commit);
toggle.addEventListener("click", (event) => {
  const box = toggle.getBoundingClientRect();
  press({ x: event.clientX || box.x + box.width / 2, y: event.clientY || box.y + box.height / 2 });
});
catchPressesDuringWave("#legal-theme-toggle", (hit, origin) => press(origin));
addEventListener("storage", (event) => { if (event.key === KEY) show(event.newValue === "dark" ? "dark" : "light"); });
show(root.dataset.theme === "dark" ? "dark" : "light");

// Let the highlight slide to the chosen link before the next page loads. A second press during the slide
// takes over: the highlight turns toward it and only that page is opened.
let leaving = 0;
document.querySelectorAll(".legal-sidebar nav, .legal-topnav").forEach((nav) => nav.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link || reduced.matches || event.button || event.ctrlKey || event.metaKey || event.shiftKey || link.hasAttribute("aria-current")) return;
  event.preventDefault();
  nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "page");
  clearTimeout(leaving);
  leaving = setTimeout(() => location.assign(link.href), 250);
}));
addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });
startSelectionMotion();
