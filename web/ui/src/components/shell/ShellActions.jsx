import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { bindCommandPalette } from "../../../../dist/features/command-palette.js";
import { createDriveSettings } from "../../../../dist/features/drive-settings.js";
import { openAccountSettings } from "../../../../dist/features/account-settings.js";
import { bindNotificationCenter } from "../../../../dist/features/notification-center.js";
import { demoActive } from "../../../../dist/features/cloud/account-session.js";
import { createAccountConnection } from "../../../../dist/features/cloud/account-connection.js";
import { rememberedAccount, rememberedSignIn } from "../../../../dist/features/cloud/account-session.js";
import { accountWorkspaceHost } from "../../../../dist/features/cloud/workspace-host.js";
import { getWorkspace, subscribe, persist, touch, replaceWorkspace, syncFromStorage, onSaved, repaint } from "../../core/workspace.js";
import { chatHostUi } from "../../pages/chats/cloud.js";
import { openDialog, toast } from "../../core/legacy-host.js";
import { TaskDialog } from "../project/dialogs.jsx";
import { saveTask } from "../../pages/project/actions.js";
import { downloadWorkspaceExport } from "../../core/workspace-export.js";
import { syncThemeFromAccount, useTheme } from "../../core/theme.js";
import { bindProfilePhoto } from "../../core/profile-photo.js";

/** Wires the top bar and sidebar buttons (search, Create, Import, Settings, Plans, notifications) to the same behaviour the old app had. Renders only the Create dialog. */
export default function ShellActions() {
  const navigate = useNavigate(), { pathname } = useLocation();
  const [task, setTask] = useState(false);
  const palette = useRef(null), centers = useRef(null), account = useRef(null), here = useRef(pathname);
  here.current = pathname;

  useEffect(() => { account.current?.paintStatus?.(); account.current?.routeChanged?.(); }, [pathname]);

  const go = useRef(navigate);
  go.current = navigate; // the router hands out a new function on every page change
  useEffect(() => {
    let lastOrigin = null; // where the Appearance card was pressed, so the theme reveal starts there
    const goto = (hash) => go.current("/" + String(hash).replace(/^#?\/?/, ""));
    const drive = createDriveSettings({ getState: getWorkspace, onImport: () => goto("docs?import=1"), onReopen: () => settings("connections"), onNotice: toast });
    const settings = (tab) => openAccountSettings({ state: getWorkspace(), openDialog, save: () => { touch(); return true; }, onChange: () => { touch(); const t = getWorkspace().theme; if (t === "dark" || t === "light") useTheme.getState().setTheme(t, lastOrigin || undefined); }, connectionsHtml: () => drive.markup(), onConnectionsOpen: () => drive.prepare() }, tab);
    palette.current = bindCommandPalette({ getState: getWorkspace, openDialog, onCommand: (command) => {
      if (command === "settings") settings();
      else if (command === "docs") goto("docs");
      else if (command === "theme") useTheme.getState().toggle();
      else if (command === "import-files") goto("docs?import=1");
      else if (command === "new-project") goto("projects?new=1");
      else if (command.startsWith("nav:")) goto(command.slice(4));
    } });
    centers.current = bindNotificationCenter({ getState: getWorkspace, save: persist, render: touch, onNotice: toast, openTask: (id) => { const t = getWorkspace().tasks.find((x) => x.id === id); if (t) goto(`project/${t.project}/backlog`); } });
    let photo = getWorkspace().profilePhoto; // the photo the account already has, so a received one is not sent back
    // Sign in / sync: the same Firebase-backed controller the old app used, given React-side callbacks.
    account.current = createAccountConnection(accountWorkspaceHost({
      getState: getWorkspace, ui: chatHostUi, refreshChat: repaint, refreshInbox: () => centers.current?.refresh?.(), openSettings: settings, syncFromStorage,
      // Sign in and create account are pages; every other account step stays a popup.
      openDialog: (title, body) => {
        if (!body.includes("data-auth-screen")) return openDialog(title, body);
        const m = document.getElementById("modal"); if (m?.open) m.close();
        goto(body.includes('data-auth-mode="signup"') ? "signup" : "login");
      },
      onNotice: toast, onChange: touch, flush: () => true, lock() {}, lockIfChanged() {},
      replaceState(next, reset) {
        photo = next.profilePhoto;
        if (next.webTheme === "dark" || next.webTheme === "light") syncThemeFromAccount(next.webTheme);
        replaceWorkspace(next, { persist: false });
        if (reset) { const m = document.getElementById("modal"); if (m?.open) m.close(); goto("home"); }
      },
    }));
    // The account library is large, so it loads once the page has painted, or at the first touch or key press.
    const connection = account.current;
    let started = false, later = null;
    const startAccount = () => { if (started) return; started = true; clearTimeout(later); void connection.start(); };
    const early = ["pointerdown", "keydown"];
    early.forEach((type) => addEventListener(type, startAccount, { once: true, capture: true }));
    // Someone who was signed in is restored at once, not after the delay.
    if (rememberedAccount() || rememberedSignIn() || /^\/(login|signup)/.test(location.pathname)) startAccount();
    else later = setTimeout(startAccount, 2500);
    let synced = null;
    const stopSaved = onSaved(() => {
      // Upload after each save, and the profile photo when it changes.
      account.current?.localSaved();
      const next = getWorkspace().profilePhoto;
      if (next !== photo) { photo = next; void account.current?.savePhoto?.(next)?.catch(() => toast("Your photo could not be uploaded yet.")); }
    });
    // Once sign-in finishes, connect the conversation already on screen.
    const signedIn = () => { photo = getWorkspace().profilePhoto; synced = setTimeout(() => account.current?.routeChanged(), 0); };
    window.addEventListener("nox-signed-in", signedIn);
    const route = () => setTimeout(() => account.current?.routeChanged(), 0);
    window.addEventListener("nox-chat-view", route);
    const stop = subscribe(() => { centers.current?.refresh?.(); account.current?.paintStatus?.(); });
    centers.current?.refresh?.();
    const click = (e) => {
      const card = e.target.closest(".account-theme-card"); if (card) { const r = card.getBoundingClientRect(); lastOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
      const el = e.target.closest("[data-action]"); if (!el) return;
      const action = el.dataset.action, inChrome = el.closest(".topbar, .sidebar, .mobile-nav");
      if (action === "close-modal") { const m = document.getElementById("modal"); if (m && m.dispatchEvent(new Event("cancel", { cancelable: true }))) m.close(); }
      else if (action === "view-plans") { document.getElementById("modal")?.open && document.getElementById("modal").close(); goto("plans"); }
      else if (action === "view-help") { document.getElementById("modal")?.open && document.getElementById("modal").close(); goto("help"); }
      else if (action === "export-workspace") { downloadWorkspaceExport(getWorkspace()); toast("Workspace archive downloaded."); }
      else if (!inChrome) return; // page buttons with the same names keep their own React handlers
      else if (action === "settings") settings();
      else if (action === "search-workspace") palette.current.open();
      else if (action === "import-files") goto("docs?import=1");
      else if (action === "new-task") { if (!getWorkspace().projects.length) toast("Create a project first."); else setTask(true); }
    };
    document.addEventListener("click", click);
    const stopPhoto = bindProfilePhoto(toast);
    return () => { started = true; clearTimeout(later); early.forEach((type) => removeEventListener(type, startAccount, { capture: true })); document.removeEventListener("click", click); stopPhoto(); stopSaved(); clearTimeout(synced); window.removeEventListener("nox-signed-in", signedIn); window.removeEventListener("nox-chat-view", route); stop(); centers.current?.cleanup?.(); };
    // Mounted once: these legacy modules add document listeners that cannot all be removed again.
  }, []);

  if (!task) return null;
  const workspace = getWorkspace(), currentId = here.current.match(/^\/project\/([^/]+)/)?.[1];
  const project = workspace.projects.find((p) => p.id === currentId) || workspace.projects[0];
  return <TaskDialog workspace={workspace} project={project} status="Not started" canDelete={false} pickProject={!currentId} onClose={() => setTask(false)}
    onSave={(pid, values) => { const r = saveTask(pid, values); if (!r.ok) return r.message; setTask(false); toast("Work item created."); return ""; }} />;
}
