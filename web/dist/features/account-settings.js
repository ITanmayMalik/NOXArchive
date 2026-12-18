import { esc,initials } from "../store.js";
import { icon } from "../icons.js";
import { profilePhotoEditor } from "./profile.js";
import {accountPlanSummary} from "./plan-screens.js";
import {appDownloadCard} from "./app-download.js";
import {accountConnectionView} from "./cloud/auth-view.js";
import {signedInAccount} from "./cloud/account-session.js";
import { morphInto } from "./dom-morph.js";

let activeSettings = null;
const tabs = [
  ["profile", "Profile", "note"],
  ["account", "Account", "users"],
  ["security", "Security", "lock"],
  ["preferences", "Preferences", "settings"],
  ["plan", "Plan", "star"],
  ["connections", "Connections", "link"],
];

/**
 * Summarises GitHub links stored on the workspace's projects (project.githubRepo) for the Connections row.
 * @param {object} state Current workspace.
 * @returns {{connected:boolean,login:string,repos:string[],sample:boolean}} Connection summary.
 */
function githubSummary(state) {
  const links = (state.projects || []).map((p) => p?.githubRepo).filter((r) => r && r.sample !== true && /^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/.test(String(r.fullName)));
  return { connected: links.length > 0, login: String(links.find((r) => r.linkedBy)?.linkedBy || "").slice(0, 39), repos: links.map((r) => r.fullName), sample: links.length > 0 && links.every((r) => r.sample === true) };
}

/**
 * Renders the GitHub row; the Connect button opens the same dialog as the project's Development tab.
 * @param {object} state Current workspace.
 * @returns {string} Escaped GitHub connection markup.
 */
function githubRow(state) {
  const g = githubSummary(state);
  return `<section class="drive-settings gh-connection" aria-label="GitHub"><div class="connection-heading"><span class="connection-logo" aria-hidden="true">${icon("link")}</span><div><h3>GitHub</h3><p>${g.connected ? `Connected${g.login ? ` as @${esc(g.login)}` : ""}${g.sample ? " (sample connection)" : ""}. Read-only: NOX can view, never change.` : "Show a repository's commits, pull requests and issues in a project's Development tab."}</p></div><span class="connection-state" data-on="${g.connected ? 1 : 0}">${g.connected ? "Connected" : "Not connected"}</span></div>${g.connected ? `<ul class="gh-repo-chips" style="display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;margin:0 0 8px" aria-label="Repositories you granted">${g.repos.map((r) => `<li class="gh-badge gh-default">${esc(r)}</li>`).join("")}</ul>` : ""}<div class="connection-actions"><button type="button" class="button primary" data-github-connect>${g.connected ? "Connect another project" : "Connect GitHub"}</button></div><p class="connection-privacy">One repository per project, available on every plan. NOX never sees your GitHub password or tokens.</p></section>`;
}

/**
 * Normalizes the browser-local identity without implying a verified online account.
 * @param {object} state Current browser workspace.
 * @returns {{displayName:string,bio:string}} Editable profile fields.
 */
function localProfile(state) {
  return {
    displayName: String(state.profile?.displayName || "You").trim().slice(0, 80) || "You",
    birthDate: String(state.profile?.birthDate || "").slice(0, 10),
    bio: String(state.profile?.bio || "").slice(0, 280),
  };
}

/**
 * Renders the inline save/discard bar when leaving a tab or closing with unsaved edits.
 * @param {{type:string,tab?:string}|null} pending Pending navigation/close intent.
 * @returns {string} Confirmation bar markup or empty string.
 */
function unsavedGuardMarkup(pending) {
  if (!pending) return "";
  const isClose = pending.type === "close" || pending.type === "github";
  return `<div class="unsaved-guard" role="alert">
    <div class="unsaved-guard-copy"><strong>Unsaved changes</strong><span>${isClose ? "Save or discard your edits before closing?" : "Save or discard your edits before switching tabs?"}</span></div>
    <div class="unsaved-guard-actions">
      <button type="button" class="button ghost" data-unsaved-action="stay">Keep editing</button>
      <button type="button" class="button secondary unsaved-discard" data-unsaved-action="discard">Discard</button>
      <button type="button" class="button primary" data-unsaved-action="save">${isClose ? "Save &amp; close" : "Save &amp; continue"}</button>
    </div>
  </div>`;
}

/**
 * Renders the form separately from photo controls to avoid nested form submissions.
 * @param {object} state Current workspace.
 * @param {object} draft Unsaved identity fields.
 * @param {{type:string,tab?:string}|null} pending Pending navigation/close intent.
 * @returns {string} Profile panel markup.
 */
function profilePanel(state, draft, pending = null) {
  const today = new Date().toISOString().slice(0, 10);
  return `<section class="account-panel" id="account-panel-profile" role="tabpanel" aria-labelledby="account-tab-profile">
    <header class="account-panel-heading account-profile-heading"><div><h3>Your profile</h3><p>Choose how you appear in NOX Archive.</p></div><span class="account-local-badge">${signedInAccount()?"Account profile":"On this device"}</span></header>
    ${profilePhotoEditor(state.profilePhoto,initials(state.profile?.displayName||"You"))}
    <form id="account-profile-form">
      <div class="account-profile-field"><label for="account-display-name">Display name<input id="account-display-name" name="displayName" autocomplete="nickname" maxlength="80" required value="${esc(draft.displayName)}" aria-describedby="account-name-help"></label>
      <p id="account-name-help" class="account-field-help">Shown on your notes and profile.</p></div>
      <div class="account-profile-field"><label for="account-birth-date"><span>Date of birth <small class="account-optional">Optional</small></span><input id="account-birth-date" name="birthDate" type="date" autocomplete="bday" min="1900-01-01" max="${today}" value="${esc(draft.birthDate)}"></label></div>
      <div class="account-profile-field"><label for="account-bio"><span>About you <small class="account-optional">Optional</small></span><textarea id="account-bio" name="bio" rows="2" maxlength="280" placeholder="A little context about what you do" aria-describedby="account-bio-help account-bio-count">${esc(draft.bio)}</textarea></label>
      <div class="account-bio-help"><p id="account-bio-help" class="account-field-help">Keep it brief.</p><output id="account-bio-count" for="account-bio">${draft.bio.length}/280</output></div></div>
      <div class="account-form-footer"><p id="account-profile-status" role="status" aria-live="polite"></p><button class="button primary" type="submit">Save profile</button></div>
    </form>
    ${unsavedGuardMarkup(pending)}
  </section>`;
}

/**
 * Sign-in, sync, workspace and security actions live on their own tab so Profile stays about you.
 * @returns {string} Account panel markup.
 */
function securityPanel() {
  return `<section class="account-panel" id="account-panel-security" role="tabpanel" aria-labelledby="account-tab-security">
    <header class="account-panel-heading"><h3>Security</h3><p>Protect how you sign in to NOX Archive.</p></header>
    ${accountConnectionView("security")}
  </section>`;
}
function accountPanel() {
  return `<section class="account-panel" id="account-panel-account" role="tabpanel" aria-labelledby="account-tab-account">
    <header class="account-panel-heading"><h3>Account</h3><p>Your sign-in, sync and backup.</p></header>
    ${accountConnectionView("account")}
  </section>`;
}

/**
 * Renders only settings that the local preview can genuinely apply.
 * @param {object} state Current workspace.
 * @returns {string} Appearance preferences markup.
 */
function preferencesPanel(state) {
  return `<section class="account-panel" id="account-panel-preferences" role="tabpanel" aria-labelledby="account-tab-preferences">
    <header class="account-panel-heading"><h3>Preferences</h3><p>Make NOX Archive comfortable for the way you work.</p></header>
    <div class="account-preference-grid"><fieldset class="account-appearance"><legend>Appearance</legend><p>Choose a theme for this browser.</p><div class="account-theme-options">
      <label class="account-theme-card"><input type="radio" name="account-theme" value="light" ${state.theme !== "dark" ? "checked" : ""}><span class="account-theme-preview account-theme-light" aria-hidden="true"><i></i><i></i><i></i></span><strong>Light</strong><span>Clear, bright surfaces</span></label>
      <label class="account-theme-card"><input type="radio" name="account-theme" value="dark" ${state.theme === "dark" ? "checked" : ""}><span class="account-theme-preview account-theme-dark" aria-hidden="true"><i></i><i></i><i></i></span><strong>Dark</strong><span>Quieter, darker surfaces</span></label>
    </div><p id="account-preferences-status" role="status" aria-live="polite"></p></fieldset>
    </div><div class="account-secondary-grid">${appDownloadCard()}<section class="account-storage-note"><span>${icon("projects")}</span><div><h4>${signedInAccount()?"Account workspace":"Saved on this browser"}</h4><p>${signedInAccount()?"Workspace changes sync with your signed-in Android devices. Theme and layout stay on this browser. Export a JSON archive anytime from Profile (scheduled automatic backups coming soon for paid plans).":"Guest data stays local. Export a JSON archive anytime from Profile, or sign in to sync across devices."}</p></div></section></div>
  </section>`;
}

/**
 * Provides sidebar tabs with native roving keyboard focus and clear selection state.
 * @param {string} active Current settings tab.
 * @returns {string} Settings navigation markup.
 */
function settingsTabs(active) {
  return `<nav class="account-tabs" aria-label="Account settings"><div role="tablist" aria-label="Account settings" style="display:contents">${tabs.map(([key, label, glyph]) => `<button type="button" role="tab" id="account-tab-${key}" data-account-tab="${key}" aria-selected="${key === active}" tabindex="${key === active ? "0" : "-1"}" ${key===active?`aria-controls="account-panel-${key}"`:""}>${icon(glyph)}<span>${label}</span></button>`).join("")}</div><div class="account-tabs-foot">By The NOX Projects<br><a href="/legal/index.html" target="_blank" rel="noopener">Legal &amp; privacy <span class="sr-only">(opens in a new tab)</span></a></div></nav>`;
}

/**
 * Opens a compact, editable account dialog with isolated form handlers and injectable connections.
 * Photo upload/removal and connection buttons deliberately retain the application's global handlers.
 * @param {object} options Integration callbacks and mutable browser workspace.
 * @param {object} options.state Workspace state with optional profile fields.
 * @param {Function} options.openDialog Opens the existing application dialog with a title and HTML body.
 * @param {Function} options.save Persists state; false or a rejected promise triggers rollback.
 * @param {Function} options.onChange Refreshes the application after a successful change.
 * @param {Function} options.connectionsHtml Renders the application's real connection controls.
 * @param {Function} options.onConnectionsOpen Binds or refreshes connection controls after rendering.
 * @param {string} initialTab Initial profile, preferences or connections panel.
 * @returns {Function} Removes settings-owned event listeners.
 */
export function openAccountSettings({ state, openDialog, save, onChange, connectionsHtml, onConnectionsOpen }, initialTab = "profile") {
  activeSettings?.();
  const controller = new AbortController();
  const { signal } = controller;
  let active = tabs.some(([key]) => key === initialTab) ? initialTab : "profile";
  let draft = localProfile(state);
  let saving = false;
  let pending = null;
  let forceClose = false;
  let connectionsCleanup = null;
  openDialog("Account & settings", '<div class="account-settings-shell"></div>');
  const modal = document.querySelector("#modal");
  const shell = modal.querySelector(".account-settings-shell");
  modal.classList.add("account-settings-dialog");

  /** Checks whether the profile draft differs from saved workspace state. */
  function isDirty() {
    const saved = localProfile(state);
    return draft.displayName !== saved.displayName || draft.birthDate !== saved.birthDate || draft.bio !== saved.bio;
  }

  /** Completes a confirmed tab switch or dialog close. */
  function completePending(action) {
    pending = null;
    if (!action) return;
    if (action.type === "tab") { active = action.tab; paint(true); }
    else if (action.type === "close") { forceClose = true; modal.close(); }
    else if (action.type === "github") {
      forceClose = true; modal.close();
      import("../../ui/src/components/connections/open.js").then((m) => m.openConnectGithub({})).catch(() => {});
    }
  }

  /** Releases only listeners and classes owned by this settings instance. */
  function cleanup() {
    connectionsCleanup?.();
    controller.abort();
    modal.classList.remove("account-settings-dialog");
    if (activeSettings === cleanup) activeSettings = null;
  }

  /**
   * Refreshes the selected panel while retaining unsaved profile field values across tabs.
   * @param {boolean} focusTab Whether to return focus to the freshly rendered selected tab.
   */
  function paint(focusTab = false) {
    connectionsCleanup?.();
    connectionsCleanup = null;
    const panel = active === "profile" ? profilePanel(state, draft, pending) : active === "account" ? accountPanel() : active === "security" ? securityPanel() : active === "preferences" ? preferencesPanel(state) : active === "plan" ? accountPlanSummary(state) :
      `<section class="account-panel" id="account-panel-connections" role="tabpanel" aria-labelledby="account-tab-connections"><header class="account-panel-heading"><h3>Connections</h3><p>Manage the services you choose to use with NOX Archive.</p></header>${githubRow(state)}${typeof connectionsHtml === "function" ? connectionsHtml() : '<p class="account-field-help">Connection controls are not available in this preview.</p>'}</section>`;
    morphInto(shell, settingsTabs(active) + panel);
    if (active === "connections") {
      const result = onConnectionsOpen?.(shell.querySelector("#account-panel-connections"));
      if (typeof result === "function") connectionsCleanup = result;
    }
    if (focusTab) modal.querySelector(`[data-account-tab="${active}"]`)?.focus();
  }

  /**
   * Displays a status without inserting untrusted strings as HTML.
   * @param {string} id Status element identity.
   * @param {string} message Status text.
   * @param {boolean} error Whether this is a failed operation.
   */
  function status(id, message, error = false) {
    const target = modal.querySelector(`#${id}`);
    if (target) { target.textContent = message; target.classList.toggle("account-error", error); }
  }

  /**
   * Retains edits locally until Save is selected.
   * @param {Event} event Field input event.
   */
  function input(event) {
    if (event.target.id === "account-display-name") draft.displayName = event.target.value;
    if (event.target.id === "account-birth-date") draft.birthDate = event.target.value;
    if (event.target.id === "account-bio") {
      draft.bio = event.target.value;
      modal.querySelector("#account-bio-count").textContent = `${draft.bio.length}/280`;
    }
    if (pending) { pending = null; modal.querySelector(".unsaved-guard")?.remove(); }
  }

  /**
   * Validates and persists profile edits, returning whether the save succeeded.
   * @returns {Promise<boolean>} True if saved cleanly.
   */
  async function saveProfile() {
    const form = modal.querySelector("#account-profile-form");
    if (saving || (form && !form.reportValidity())) return false;
    const displayName = draft.displayName.trim();
    if (!displayName) {
      status("account-profile-status", "Enter a display name.", true);
      modal.querySelector("#account-display-name")?.focus();
      return false;
    }
    const previous = state.profile;
    const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate) ? draft.birthDate : "";
    state.profile = {
      displayName: displayName.slice(0, 80),
      bio: draft.bio.trim().slice(0, 280),
      ...(birthDate ? { birthDate } : {}),
    };
    saving = true;
    const button = form?.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    let saved = false;
    try { saved = typeof save === "function" && await save(state) !== false; } catch { saved = false; }
    if (!saved) {
      if (previous === undefined) delete state.profile; else state.profile = previous;
      status("account-profile-status", "Could not save your profile. Browser storage may be full or unavailable.", true);
    } else {
      draft = localProfile(state);
      onChange?.();
      status("account-profile-status", "Profile saved on this browser.");
    }
    if (button) button.disabled = false;
    saving = false;
    return saved;
  }

  /**
   * Prompts inline or runs pending confirm actions before switching tabs or closing.
   * @param {MouseEvent} event Button activation.
   */
  async function click(event) {
    const guardBtn = event.target.closest?.("[data-unsaved-action]");
    if (guardBtn && !saving) {
      event.preventDefault();
      const action = guardBtn.dataset.unsavedAction;
      if (action === "stay") { pending = null; modal.querySelector(".unsaved-guard")?.remove(); return; }
      if (action === "discard") { const next = pending; draft = localProfile(state); completePending(next); return; }
      if (action === "save") {
        const next = pending;
        if (await saveProfile()) completePending(next);
        else { pending = null; modal.querySelector(".unsaved-guard")?.remove(); }
      }
      return;
    }
    if (event.target.closest?.("[data-github-connect]")) {
      event.preventDefault();
      if (isDirty()) {
        pending = { type: "github" };
        if (active !== "profile") active = "profile";
        paint();
        modal.querySelector('[data-unsaved-action="save"]')?.focus();
        return;
      }
      forceClose = true;
      modal.close();
      import("../../ui/src/components/connections/open.js").then((m) => m.openConnectGithub({})).catch(() => {});
      return;
    }
    const target = event.target.closest("[data-account-tab]");
    if (!target || saving) return;
    const nextTab = target.dataset.accountTab;
    if (nextTab !== active && isDirty()) {
      pending = { type: "tab", tab: nextTab };
      paint();
      modal.querySelector('[data-unsaved-action="save"]')?.focus();
      return;
    }
    pending = null;
    active = nextTab;
    paint(true);
  }

  /**
   * Moves keyboard selection across settings tabs, preserving a single tab stop.
   * @param {KeyboardEvent} event Settings keyboard event.
   */
  function keydown(event) {
    if (!event.target.matches("[data-account-tab]") || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key) || saving) return;
    event.preventDefault();
    const index = tabs.findIndex(([key]) => key === active);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 :
      (index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) + tabs.length) % tabs.length;
    const nextTab = tabs[next][0];
    if (nextTab !== active && isDirty()) {
      pending = { type: "tab", tab: nextTab };
      paint();
      modal.querySelector('[data-unsaved-action="save"]')?.focus();
      return;
    }
    pending = null;
    active = nextTab;
    paint(true);
  }

  /**
   * Prompts inline when closing via Escape, ×, or backdrop click with unsaved edits.
   * @param {Event} event Cancelable dialog cancel event.
   */
  function onCancel(event) {
    if (forceClose || !isDirty()) return;
    event.preventDefault();
    pending = { type: "close" };
    if (active !== "profile") active = "profile";
    paint();
    modal.querySelector('[data-unsaved-action="save"]')?.focus();
  }

  /**
   * Persists validated profile edits and restores the previous object if storage fails.
   * @param {SubmitEvent} event Account profile submission.
   */
  async function submit(event) {
    if (event.target.id !== "account-profile-form") return;
    event.preventDefault();
    event.stopPropagation();
    await saveProfile();
  }

  /**
   * Applies a theme only when browser storage accepts the change.
   * @param {Event} event Theme radio selection.
   */
  async function change(event) {
    if (!event.target.matches('input[name="account-theme"]') || saving) return;
    const previous = state.theme, prevWeb = state.webTheme;
    state.theme = event.target.value === "dark" ? "dark" : "light";
    state.webTheme = state.theme;
    saving = true;
    let saved = false;
    try { saved = typeof save === "function" && await save(state) !== false; } catch { saved = false; }
    if (!saved) {
      state.theme = previous;
      if (prevWeb === undefined) delete state.webTheme; else state.webTheme = prevWeb;
      paint();
      status("account-preferences-status", "Could not save the theme. Your previous appearance was kept.", true);
    } else {
      onChange?.();
      status("account-preferences-status", "Appearance saved on this browser.");
    }
    saving = false;
  }

  modal.addEventListener("input", input, { signal });
  modal.addEventListener("click", click, { signal });
  modal.addEventListener("keydown", keydown, { signal });
  modal.addEventListener("submit", submit, { signal });
  modal.addEventListener("change", change, { signal });
  modal.addEventListener("cancel", onCancel, { signal });
  modal.addEventListener("close", cleanup, { signal, once: true });
  activeSettings = cleanup;
  paint();
  modal.querySelector(`[data-account-tab="${active}"]`)?.focus({ preventScroll: true });
  return cleanup;
}

