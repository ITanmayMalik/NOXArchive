// Generated from dist/index.html: identical markup and class names so the legacy CSS applies unchanged.
import { MainNav, MobileNav, Icon } from "./ShellParts.jsx";
import { useEffect, useSyncExternalStore } from "react";
import { bindResizablePanels } from "../../../../dist/features/resizable-panels.js";
import { demoActive, rememberedAccount, rememberedSignIn, signedInAccount } from "../../../../dist/features/cloud/account-session.js";
import { currentPlan } from "../../../../dist/features/plans.js";
import { subscribe, useWorkspace } from "../../core/workspace.js";
import { profilePhoto } from "../../../../dist/features/profile.js";

/** Your own photo, or your initials until you add one. */
function MyFace() {
  const photo = useWorkspace((s) => profilePhoto(s.profilePhoto)), name = useWorkspace((s) => s.profile?.displayName || "You");
  return photo ? <img src={photo} alt="" /> : name.split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase().padEnd(2, name[1]?.toUpperCase() || "");
}
/** The line under the profile name: the signed-in or cached account's own plan. */
const profileLine = () => {
  if (signedInAccount()) return `${currentPlan().name} plan`;
  const cached = rememberedAccount();
  return cached?.planName ? `${cached.planName} plan` : rememberedSignIn() ? "Account plan" : "Saved on this device";
};
export default function LegacyShell({ children, crumb, theme, toggleTheme, active }) {
  // The sidebar drag handle works on every page, so it is bound once here, not per screen.
  useEffect(() => { const r = bindResizablePanels(); window.noxRefreshPanels = r.refresh; return () => { delete window.noxRefreshPanels; r.cleanup(); }; }, []);
  const demo = demoActive();
  const planLine = useSyncExternalStore(subscribe, profileLine);
  return (<>
    <a className="skip" href="#main">Skip to workspace</a>
    <button id="sidebar-toggle" type="button" aria-label="Collapse sidebar" aria-controls="workspace-sidebar" aria-expanded="true" title="Collapse sidebar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 4h16v16H4ZM9 4v16m7-11-3 3 3 3"/></svg></button>
    <aside className="sidebar" id="workspace-sidebar" aria-label="Workspace navigation">
      <a className="brand" href="/" aria-label="NOX Archive home"
        ><img className="brand-logo brand-logo-light" src="/brand/nox-compact-on-light.svg" alt="" width="96" height="40" /><img className="brand-logo brand-logo-dark" src="/brand/nox-compact-sage.svg" alt="" width="96" height="40" /><img className="brand-icon" src="/mark.svg" alt="" width="32" height="32" /></a
      >
      <div className="nav-caption">NAVIGATION</div>
      <MainNav active={active} />
      <div id="workspace-shortcuts"></div>
      <div className="sidebar-bottom">
        <div className="sidebar-utility-row" aria-label="Workspace tools">
          <div id="app-download-slot"></div>
          <button className="plan-shortcut" data-action="view-plans" aria-label="View plans" title="View plans"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/></svg><span>Plans</span></button>
        </div>
        <button className="profile" data-action="settings" title="Account settings">
          <span className="avatar mine" aria-hidden="true"><MyFace /></span
          ><span className="profile-copy"><strong>You</strong><small>{planLine}</small></span
          ><span className="profile-settings-mark" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg></span>
        </button>
      </div>
    </aside>
    <div className="panel-resizer workspace-resizer" data-resize-panel="workspace" role="separator" tabIndex="0" aria-label="Resize workspace sidebar" aria-orientation="vertical" aria-controls="workspace-sidebar" aria-valuemin="200" aria-valuemax="320" aria-valuenow="232" title="Drag to resize · Arrow keys to adjust · Double-click to reset"></div>
    <span className="sr-only" id="panel-resize-status" role="status" aria-live="polite"></span>
    <div className="workspace-shell">
      <header className="topbar">
        <div className="breadcrumb">
          <a id="breadcrumb" href={crumb.href}>{crumb.parent}</a><span>/</span
          ><strong id="page-name">{crumb.name}</strong>
        </div>
        <button className="global-search" data-action="search-workspace" aria-keyshortcuts="Control+k Meta+k">
          <svg className="global-search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><span>Search NOX Archive</span><kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <div className="top-actions">
          <button id="account-sync-status" className="cloud-sync-status" type="button" data-cloud-action="account" data-phase={signedInAccount() || rememberedAccount() || rememberedSignIn() ? "account" : "guest"} title={rememberedAccount()?.email ? `${rememberedAccount().email} · Synced with your account` : "Sign in to sync with Android"}>{signedInAccount() || rememberedAccount() || rememberedSignIn() ? "Synced with your account" : "Sign in"}</button>
          <button id="notifications-toggle" type="button" className="icon-button header-center-toggle" popoverTarget="notification-center" aria-label="Notifications" aria-haspopup="dialog" aria-expanded="false" title="Notifications"><Icon name="bell" /></button>
          <button id="invitations-toggle" type="button" className="icon-button header-center-toggle" popoverTarget="invitation-center" aria-label="Invitations" aria-haspopup="dialog" aria-expanded="false" title="Invitations"><Icon name="mail" /></button>
          <button type="button" className="icon-button" data-action="view-help" aria-label="Help, changelog and feedback" title="Help & feedback"><Icon name="info" /></button>
          <a id="document-home" className="icon-button" href="/" aria-label="Go to Home" title="Home"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z"/></svg></a>
          <button id="mobile-shortcuts-toggle" className="icon-button" type="button" aria-label="Open starred shortcuts" title="Starred shortcuts">☆</button>
          <button className="icon-button" data-action="import-files" aria-label="Import notes or work items" title="Import notes or work items"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7z"/><path d="M14 3v4h4"/><path d="M12 10.5v6m0 0-2.5-2.5M12 16.5l2.5-2.5"/></svg></button>
          <button className="button primary global-create" data-action="new-task">Create</button>
          <button
            className="icon-button"
            data-action="theme" onClick={(e) => toggleTheme({ x: e.clientX, y: e.clientY })}
            aria-label="Toggle light or dark theme"
            id="theme-toggle"
          ><Icon name={theme === "dark" ? "sun" : "moon"} /></button
          ><button
            className="avatar mine small"
            data-action="settings"
            aria-label="Open account settings"
          >
            <MyFace />
          </button>
        </div>
      </header>
      <main id="main" tabIndex="-1">{children}</main>

      <footer className="app-footer" aria-label="Site footer">
        <div className="app-footer-bar">
          <a className="app-footer-logo" href="/" aria-label="NOX Archive home"><img className="brand-logo brand-logo-light" src="/brand/nox-compact-on-light.svg" alt="" width="96" height="40" /><img className="brand-logo brand-logo-dark" src="/brand/nox-compact-sage.svg" alt="" width="96" height="40" /></a>
          <nav aria-label="Legal and company">
            <ul>
              <li><a href="/overview/">Overview</a></li>
              <li><a href="/legal/terms.html">Terms</a></li>
              <li><a href="/legal/privacy.html">Privacy</a></li>
              <li><a href="/legal/cookies.html">Cookies</a></li>
              <li><a href="/legal/billing.html">Billing</a></li>
              <li><a href="/legal/security.html">Security</a></li>
              <li><a href="/legal/index.html">All policies</a></li>
              <li><a href="mailto:info@noxstdio.com">Contact</a></li>
            </ul>
          </nav>
        </div>
        <p className="app-footer-legal">© 2026 The NOX Projects · Calgary, Alberta, Canada. Mandatory legal rights are not waived by these policies.</p>
      </footer>

    </div>
    <MobileNav active={active} />
    <dialog id="modal" aria-labelledby="modal-title"></dialog>
    <input id="workspace-import-files" type="file" accept=".txt,.md,.markdown,.html,.htm,.docx,.csv" multiple hidden />
    <div id="toast" role="status" aria-live="polite"></div>
  </>);
}
