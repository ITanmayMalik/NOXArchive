/* Runs before first paint: light unless the visitor explicitly chose dark (same key as the app). */
try { document.documentElement.dataset.theme = localStorage.getItem("nox.theme.v1") === "dark" ? "dark" : "light"; } catch { document.documentElement.dataset.theme = "light"; }
