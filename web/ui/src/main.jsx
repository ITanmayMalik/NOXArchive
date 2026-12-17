import "./core/addresses.js"; // first, so shared modules use paths from the start
import { createRoot } from "react-dom/client";
import "./styles/app.css";
import App from "./App.jsx";
import { preloadPages } from "./routes.jsx";
import { startOutsideClose } from "./core/outside-close.js";
import { startInputGuard } from "./core/input-guard.js";
startInputGuard();
startOutsideClose();
createRoot(document.getElementById("root")).render(<App />);
preloadPages();

// Repeat visits load from cache. Skipped in dev and on non-https hosts.
if ("serviceWorker" in navigator && import.meta.env.PROD && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
