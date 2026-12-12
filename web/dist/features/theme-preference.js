export const THEME_STORAGE_KEY = "nox.theme.v1";

/** Reads only the shared appearance preference, never workspace or account content. @param {string|null} fallback Appearance used when no valid choice is stored. @returns {string|null} Light, dark or the supplied fallback. */
export function readThemePreference(fallback = null) {
  try { const value = localStorage.getItem(THEME_STORAGE_KEY); return value === "light" || value === "dark" ? value : fallback; }
  catch { return fallback; }
}

/** Stores an explicit browser-wide appearance choice without failing the current screen. @param {string} theme Light or dark. @returns {boolean} Whether the preference was saved. */
export function saveThemePreference(theme) {
  if (theme !== "light" && theme !== "dark") return false;
  try { if (localStorage.getItem(THEME_STORAGE_KEY) !== theme) localStorage.setItem(THEME_STORAGE_KEY, theme); return true; }
  catch { return false; }
}
