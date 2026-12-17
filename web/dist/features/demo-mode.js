// The demo workspace was removed. This only hands people who were still in it their own workspace back.
const FLAG = "nox.demo.v1";
const WORKSPACE = "bulletin.workspace.v1";
const BACKUP = "bulletin.workspace.pre-demo.v1";

/** Restores the visitor's own workspace if the demo was left open. */
export function demoFromUrl() {
  try {
    if (localStorage.getItem(FLAG) !== "1") return;
    const backup = localStorage.getItem(BACKUP);
    if (backup) localStorage.setItem(WORKSPACE, backup); else localStorage.removeItem(WORKSPACE);
    localStorage.removeItem(BACKUP);
    localStorage.removeItem(FLAG);
  } catch { /* private browsing */ }
}

// The older page script still imports these; with the demo gone they do nothing.
export const enterDemo = () => false;
export const exitDemo = () => false;
export const bindDemoMode = () => {};
