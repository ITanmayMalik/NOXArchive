import {address} from "./address.js";
import { demoWorkspace } from "./demo-data.js";
import { demoActive } from "./cloud/account-session.js";

const FLAG = "nox.demo.v1";
const WORKSPACE = "bulletin.workspace.v1";
const BACKUP = "bulletin.workspace.pre-demo.v1";

/** Switches to the demo workspace, keeping the visitor's own guest workspace to restore on exit. */
export function enterDemo() {
  try {
    if (!demoActive()) {
      const existing = localStorage.getItem(WORKSPACE);
      if (existing) localStorage.setItem(BACKUP, existing); else localStorage.removeItem(BACKUP);
    }
    localStorage.setItem(WORKSPACE, JSON.stringify(demoWorkspace()));
    localStorage.setItem(FLAG, "1");
  } catch { return false; }
  address.go("/home");
  location.reload();
  return true;
}

/** Puts the visitor's own workspace back without moving or reloading the page. */
export function leaveDemo() {
  try {
    const backup = localStorage.getItem(BACKUP);
    if (backup) localStorage.setItem(WORKSPACE, backup); else localStorage.removeItem(WORKSPACE);
    localStorage.removeItem(BACKUP);
    localStorage.removeItem(FLAG);
  } catch { return false; }
  return true;
}

/** Restores the visitor's own workspace, or an empty one, and leaves demo mode. */
export function exitDemo() {
  if (!leaveDemo()) return false;
  address.go("/home");
  location.reload();
  return true;
}

/** Shows a persistent notice while demo mode is on and wires reset/exit. @param {function(string):void} notify Toast. */
export function bindDemoMode(notify) {
  if (!window.__demoStarter) { window.__demoStarter = true; document.addEventListener("click", (event) => { if (event.target.closest("[data-action=\"load-demo\"]")) enterDemo(); }); }
  document.getElementById("demo-banner")?.remove();
  if (!demoActive()) return;
  const bar = document.createElement("div");
  bar.id = "demo-banner";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Demo mode");
  bar.innerHTML = '<p><strong>Demo workspace</strong> · Unlimited plan unlocked for testing · stored only on this device</p><div><button type="button" class="button secondary" data-demo="reset">Reset demo data</button><button type="button" class="button secondary" data-demo="exit">Exit demo</button></div>';
  bar.addEventListener("click", (event) => {
    const action = event.target.closest("[data-demo]")?.dataset.demo;
    if (action === "reset") { if (enterDemo()) notify("Demo data reset."); }
    if (action === "exit" && confirm("Exit the demo and restore your own workspace? Demo changes will be discarded.")) exitDemo();
  });
  document.querySelector(".workspace-shell").prepend(bar);
}

/** Enters demo mode when the page is opened with ?demo=1, then removes the parameter. */
export function demoFromUrl() {
  const url = new URL(location.href);
  if (url.searchParams.get("demo") !== "1") return;
  url.searchParams.delete("demo");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  if (!demoActive()) enterDemo();
}
