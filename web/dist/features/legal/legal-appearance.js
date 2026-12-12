import { readThemePreference, saveThemePreference, THEME_STORAGE_KEY } from "../theme-preference.js";

const media = matchMedia("(prefers-color-scheme: dark)");
const toggle = document.querySelector("#legal-theme-toggle");

/** Applies appearance without changing policy content or reading account data. @param {string} theme Selected palette. */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  toggle.hidden = false;
  const dark = theme === "dark";
  const label = dark ? "Light mode" : "Dark mode";
  toggle.setAttribute("aria-label", `Switch to ${label.toLowerCase()}`);
  toggle.querySelector("span").textContent = label;
  toggle.querySelector("svg").innerHTML = dark
    ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
    : '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4a8.5 8.5 0 1 0 11.5 11.5Z"/>';
}

/** Switches the palette and persists the explicit choice for legal pages and the app. */
function changeTheme() {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(theme);
  const saved = saveThemePreference(theme);
  document.querySelector("#legal-theme-status").textContent = `${theme === "dark" ? "Dark" : "Light"} mode${saved ? "" : " · could not save preference"}.`;
}

/** Matches the app: light unless the user explicitly chose dark; system changes are ignored. */
function systemThemeChanged() {}

/** Follows appearance changes from another tab without navigating or moving keyboard focus. @param {StorageEvent} event Browser storage notification. */
function storageChanged(event) {
  if (event.key === THEME_STORAGE_KEY || event.key === null) applyTheme(readThemePreference("light"));
}

applyTheme(readThemePreference("light"));
toggle.addEventListener("click", changeTheme);
media.addEventListener("change", systemThemeChanged);
window.addEventListener("storage", storageChanged);
