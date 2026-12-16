// Theme button and selection animation for the policy pages, matching the workspace.
import { startSelectionMotion } from "./selection-motion.js";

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

toggle.addEventListener("click", (event) => {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  const commit = () => { show(next); try { localStorage.setItem(KEY, next); } catch {} };
  if (!document.startViewTransition || reduced.matches) return commit();
  // The same circular reveal as the app, growing from the button.
  const box = toggle.getBoundingClientRect();
  const x = event.clientX || box.x + box.width / 2, y = event.clientY || box.y + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(commit).ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 650, easing: "cubic-bezier(.33,1,.68,1)", pseudoElement: "::view-transition-new(root)" }));
});
addEventListener("storage", (event) => { if (event.key === KEY) show(event.newValue === "dark" ? "dark" : "light"); });
show(root.dataset.theme === "dark" ? "dark" : "light");

// Let the highlight slide to the chosen link before the next page loads.
document.querySelector(".legal-sidebar nav")?.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link || reduced.matches || event.button || event.ctrlKey || event.metaKey || event.shiftKey || link.hasAttribute("aria-current")) return;
  event.preventDefault();
  link.parentElement.closest("nav").querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "page");
  setTimeout(() => location.assign(link.href), 250);
});
addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });
startSelectionMotion();
