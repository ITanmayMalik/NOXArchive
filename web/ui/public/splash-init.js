/* Runs synchronously before first paint: applies saved theme and opens the splash cleanly before the app renders. */
(() => {
  const root = document.documentElement;
  let theme = "light";
  try {
    const saved = localStorage.getItem("nox.theme.v1");
    if (saved === "dark" || saved === "light") theme = saved;
    else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) theme = "dark";
  } catch { /* private browsing */ }
  root.dataset.theme = theme;

  let splashed = false;
  try { splashed = sessionStorage.getItem("nox.splashed") === "1"; } catch { /* ignore */ }
  if (location.search.includes("preview=welcome")) splashed = false;
  if (splashed) return;

  root.dataset.splash = "on";
  const reduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const done = () => {
    if (root.dataset.splash !== "on") return;
    root.dataset.splash = "done";
    try { sessionStorage.setItem("nox.splashed", "1"); } catch { /* ignore */ }
    document.getElementById("nox-boot-splash")?.remove();
    window.dispatchEvent(new CustomEvent("nox-splash-done"));
  };
  const timer = window.setTimeout(done, reduced ? 300 : 1950);
  const bind = () => {
    const el = document.getElementById("nox-boot-splash");
    if (el) el.addEventListener("click", () => { window.clearTimeout(timer); done(); }, { once: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once: true });
  else bind();
})();
