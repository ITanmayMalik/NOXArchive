import {address} from "./address.js";
import { esc } from "../store.js";
import { icon } from "../icons.js";
import {projectIcon} from "./project-create-data.js";

export const NAVIGATION_STORAGE_KEY = "bulletin.navigation.v1";
export const RECENT_SHORTCUT_LIMIT = 20;
/** The NOX document and sheet icons, the same drawing as ui/src/components/docs/FileIcon.jsx. */
const fileIcon = (kind) => `<svg class="nox-file-icon ${kind === "sheet" ? "is-sheet" : "is-doc"}" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path class="page" d="M6 1.5h8.25L20.5 7.75V20a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 20V4A2.5 2.5 0 0 1 6 1.5Z"/><path class="fold" d="M14.25 1.5 20.5 7.75H16a1.75 1.75 0 0 1-1.75-1.75Z"/>${kind === "sheet" ? '<path class="mark" fill-rule="evenodd" d="M7 10.5h10a.75.75 0 0 1 .75.75v7.5a.75.75 0 0 1-.75.75H7a.75.75 0 0 1-.75-.75v-7.5A.75.75 0 0 1 7 10.5Zm.75 1.5v1.9h3.5V12Zm5 0v1.9h3.5V12Zm-5 3.4V18h3.5v-2.6Zm5 0V18h3.5v-2.6Z"/>' : '<path class="mark" d="M7 11h10v1.6H7Zm0 3.2h10v1.6H7Zm0 3.2h6.5V19H7Z"/>'}</svg>`;
const kinds = new Set(["project", "note", "chat"]);
const defaultNavigation = { collapsed: false, projectsExpanded: true };

/**
 * Resolves a saved reference against current workspace records rather than trusting stale labels or URLs.
 * @param {object} state Current workspace.
 * @param {{kind:string,id:string}} reference Record identity.
 * @returns {object|null} Current display metadata and safe route, or null for deleted/invalid references.
 */
export function resolveShortcut(state, reference) {
  if (!reference || !kinds.has(reference.kind) || typeof reference.id !== "string") return null;
  const { kind, id } = reference;
  if (kind === "project") {
    const project = state.projects.find((item) => item.id === id);
    return project ? { kind, id, title: project.name, subtitle: "Project", type: "Project", project: project.name, projectId: id, icon: "projects", href: address.href(`/project/${encodeURIComponent(id)}`) } : null;
  }
  if (kind === "note") {
    const note = state.notes.find((item) => item.id === id);
    if (!note) return null;
    const project = state.projects.find((item) => item.id === note.project);
    if (!project && note.project) return null;
    const title = note.sourceName || note.title || String(note.body ?? "").split("\n").find((line) => line.trim()) || `${note.author || "Your"} note`;
    return { kind, id, title, subtitle: `${note.kind === "sheet" ? "Sheet" : "Note"} · ${project?.name||"Personal docs"}`, project: project?.name||"Personal docs", projectId: project?.id||"", icon: "note", fileKind: note.kind === "sheet" ? "sheet" : "doc", type: note.kind === "sheet" ? "Sheet" : "Note", href: address.href(`/note/${encodeURIComponent(id)}`) };
  }
  const direct = state.directs.find((item) => item.id === id);
  if (direct) return { kind, id, title: direct.name, subtitle: "Direct message", type: "Direct message", project: "-", icon: "chats", href: address.href("/chats") };
  const group=(state.groupChats||[]).find(item=>item.id===id);
  if(group)return {kind,id,title:group.name,subtitle:"Group chat",type:"Group chat",project:"-",icon:"chats",href:address.href(`/chats/${encodeURIComponent(id)}`)};
  const project = state.projects.find((item) => item.id === id);
  return project ? { kind, id, title: project.name, subtitle: "Project chat", type: "Project chat", project: project.name, projectId: id, icon: "chats", href: address.href("/chats") } : null;
}

/**
 * Filters deleted records, deduplicates references and bounds recent history without inventing visits.
 * @param {object} state Current workspace.
 * @param {string} collection starred or recent.
 * @returns {Array<object>} Valid normalized references.
 */
export function shortcutReferences(state, collection = "starred") {
  const input = Array.isArray(state[collection]) ? state[collection] : [];
  const source = input.flatMap((record) => {
    if (!resolveShortcut(state, record)) return [];
    if (collection !== "recent") return [{ kind: record.kind, id: record.id }];
    const openedAt = typeof record.openedAt === "number" ? record.openedAt : Date.parse(record.openedAt);
    return Number.isFinite(openedAt) && openedAt >= 0 && Number.isFinite(new Date(openedAt).getTime()) ? [{ kind: record.kind, id: record.id, openedAt }] : [];
  });
  if (collection === "recent") source.sort((first, second) => second.openedAt - first.openedAt);
  const seen = new Set();
  return source.filter((record) => { const key = `${record.kind}:${record.id}`; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, collection === "recent" ? RECENT_SHORTCUT_LIMIT : source.length);
}

/**
 * Builds a bounded newest-first recent history for one actual opened item.
 * @param {object} state Current workspace.
 * @param {string} kind Item kind.
 * @param {string} id Item identity.
 * @param {number} openedAt Actual visit time in milliseconds.
 * @returns {Array<object>|null} Updated references, or null for an invalid identity.
 */
export function recentShortcutRecords(state, kind, id, openedAt = Date.now()) {
  if (!resolveShortcut(state, { kind, id }) || !Number.isFinite(openedAt) || openedAt < 0 || !Number.isFinite(new Date(openedAt).getTime())) return null;
  return [{ kind, id, openedAt }, ...shortcutReferences(state, "recent").filter((item) => item.kind !== kind || item.id !== id)].slice(0, RECENT_SHORTCUT_LIMIT);
}

/**
 * Computes a star toggle without mutating the workspace before persistence can be checked.
 * @param {object} state Current workspace.
 * @param {string} kind Item kind.
 * @param {string} id Item identity.
 * @returns {{records:Array<object>,added:boolean}|null} New starred references and toggle direction.
 */
export function toggledShortcutRecords(state, kind, id) {
  if (!resolveShortcut(state, { kind, id })) return null;
  const existing = shortcutReferences(state, "starred"), added = !existing.some((item) => item.kind === kind && item.id === id);
  return { added, records: added ? [{ kind, id }, ...existing] : existing.filter((item) => item.kind !== kind || item.id !== id) };
}

/**
 * Reads sidebar preferences independently from workspace content, recovering from malformed or blocked storage.
 * @param {Storage} storage Browser-local storage or a test equivalent.
 * @returns {{collapsed:boolean,projectsExpanded:boolean}} Valid preferences.
 */
export function readNavigationPreferences(storage = null) {
  try {
    const parsed = JSON.parse((storage || globalThis.localStorage).getItem(NAVIGATION_STORAGE_KEY));
    return { collapsed: typeof parsed?.collapsed === "boolean" ? parsed.collapsed : false, projectsExpanded: typeof parsed?.projectsExpanded === "boolean" ? parsed.projectsExpanded : true };
  } catch { return { ...defaultNavigation }; }
}

/**
 * Saves only the bounded navigation preference schema.
 * @param {object} preferences Sidebar collapse and disclosure state.
 * @param {Storage} storage Browser-local storage or a test equivalent.
 * @returns {boolean} Whether the write succeeded.
 */
export function saveNavigationPreferences(preferences, storage = null) {
  try { (storage || globalThis.localStorage).setItem(NAVIGATION_STORAGE_KEY, JSON.stringify({ version: 1, collapsed: !!preferences.collapsed, projectsExpanded: !!preferences.projectsExpanded })); return true; }
  catch { return false; }
}

/**
 * Creates Starred/Recent popovers, direct project/note shortcuts, and separately persisted sidebar disclosures.
 * @param {object} options Host integration callbacks.
 * @param {Function} options.getState Returns the current mutable workspace.
 * @param {Function} options.save Persists current workspace state, returning false on failure.
 * @param {Function} options.onChange Refreshes the host after a successful star change.
 * @param {Function} options.onNavigate Opens an item using its kind and ID.
 * @param {Function} options.onNotice Announces persistence failures or completed actions.
 * @param {Function} options.onSidebarChange Refreshes responsive sizing after a collapse change.
 * @returns {object} Rendering, visit recording, star toggling and cleanup operations.
 */
export function createWorkspaceShortcuts({ getState, save, onChange = () => {}, onNavigate = () => {}, onNotice = () => {}, onSidebarChange = () => {} }) {
  let preferences = readNavigationPreferences();
  const popupIds = { starred: "workspace-starred-popover", recent: "workspace-recent-popover" };
  const listeners = new AbortController();
  let sidebarMotionTimer;
  const sidebarAnimations = new Set();

  /** Applies compact navigation without replacing the user's saved resize preference. */
  function applyNavigation() {
    document.documentElement.classList.toggle("sidebar-collapsed", preferences.collapsed);
    const button = document.querySelector("#sidebar-toggle");
    if (button) { button.setAttribute("aria-expanded", String(!preferences.collapsed)); button.setAttribute("aria-label", preferences.collapsed ? "Expand sidebar" : "Collapse sidebar"); button.title = preferences.collapsed ? "Expand sidebar" : "Collapse sidebar"; }
    const mobile = document.querySelector("#mobile-shortcuts-toggle");
    if (mobile) { mobile.setAttribute("popovertarget", popupIds.starred); mobile.setAttribute("aria-controls", popupIds.starred); }
  }

  /** Persists a navigation change before applying its visible state. @param {object} next Requested preferences. @returns {boolean} Whether the change succeeded. */
  function setNavigation(next) {
    if (!saveNavigationPreferences(next)) { onNotice("Could not save your sidebar preference. Browser storage may be unavailable."); return false; }
    const root = document.documentElement;
    const animate = next.collapsed !== preferences.collapsed && innerWidth > 760 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tools = animate ? [...document.querySelectorAll(".sidebar-utility-row .app-download-button, .sidebar-utility-row .plan-shortcut")] : [];
    const before = new Map(tools.map(el => [el, el.getBoundingClientRect()]));
    sidebarAnimations.forEach(animation => animation.cancel());
    sidebarAnimations.clear();
    clearTimeout(sidebarMotionTimer);
    if (animate) {
      root.classList.add("sidebar-moving");
      void root.offsetWidth; // Commit the starting geometry before changing the width.
    } else root.classList.remove("sidebar-moving");
    preferences = next; applyNavigation(); onSidebarChange(preferences.collapsed);
    if (animate) {
      for (const el of tools) {
        if (typeof el.animate !== "function") continue;
        const start = before.get(el), end = el.getBoundingClientRect();
        const animation = el.animate([{ transform: `translate(${start.left-end.left}px, ${start.top-end.top}px)` }, { transform: "translate(0, 0)" }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
        sidebarAnimations.add(animation);
        animation.onfinish = () => sidebarAnimations.delete(animation);
      }
      sidebarMotionTimer = setTimeout(() => root.classList.remove("sidebar-moving"), 320);
    }
    return true;
  }

  /** Renders a safe open-item link with an optional adjacent star button. @param {object} reference Valid reference. @param {boolean} starControl Whether to offer a star toggle. @returns {string} Row markup. */
  function itemRow(reference, starControl = false) {
    const state = getState(), item = resolveShortcut(state, reference); if (!item) return "";
    const starred = shortcutReferences(state).some((record) => record.kind === item.kind && record.id === item.id);
    return `<div class="workspace-shortcut-item"><a href="${esc(item.href)}" class="workspace-shortcut-open" data-shortcut-kind="${item.kind}" data-shortcut-id="${esc(item.id)}" ${item.kind === "project" ? `data-import-project="${esc(item.id)}"` : ""} title="${esc(item.title)}"><span class="workspace-shortcut-icon">${item.kind === "project" ? projectIcon(state.projects.find(project=>project.id===item.id)) : item.fileKind ? fileIcon(item.fileKind) : icon(item.icon)}</span><span class="workspace-shortcut-copy"><strong>${esc(item.title)}</strong><small>${esc(item.subtitle)}</small></span></a>${starControl ? `<button class="workspace-shortcut-star ${starred ? "is-starred" : ""}" data-shortcut-star-kind="${item.kind}" data-shortcut-id="${esc(item.id)}" aria-label="${starred ? "Unstar" : "Star"} ${esc(item.title)}" aria-pressed="${starred}">${starred ? "★" : "☆"}</button>` : ""}</div>`;
  }

  /** Updates each native popover while retaining its top-layer element identity. @param {string} collection starred or recent. */
  function renderPopover(collection) {
    let popup = document.getElementById(popupIds[collection]);
    if (!popup) { popup = document.createElement("div"); popup.id = popupIds[collection]; popup.className = "workspace-shortcut-popover"; popup.setAttribute("popover", "auto"); popup.setAttribute("aria-label", collection === "starred" ? "Starred items" : "Recent items"); document.body.append(popup); popup.addEventListener("toggle", syncPopupButtons, { signal: listeners.signal }); }
    const records = shortcutReferences(getState(), collection).slice(0, collection === "starred" ? 6 : 8);
    popup.innerHTML = `<header class="workspace-shortcut-popup-heading"><h2>${collection === "starred" ? "Starred" : "Recent"}</h2><button popovertarget="${popup.id}" popovertargetaction="hide" aria-label="Close ${collection} popup">${icon("close")}</button></header><div class="workspace-shortcut-popup-tabs"><button data-shortcut-popup="starred" aria-pressed="${collection === "starred"}">Starred</button><button data-shortcut-popup="recent" aria-pressed="${collection === "recent"}">Recent</button></div><div class="workspace-shortcut-popup-list">${records.length ? records.map((record) => itemRow(record, true)).join("") : `<div class="workspace-shortcut-empty"><strong>${collection === "starred" ? "No starred items yet" : "No recent items yet"}</strong><p>${collection === "starred" ? "Star projects, notes or conversations to keep them close." : "Projects, notes and conversations appear here after you open them."}</p></div>`}</div><footer><a href="${address.href(`/${collection}`)}" data-shortcut-collection="${collection}">View all ${collection}</a></footer>`;
  }

  /** Synchronizes explicit accessible popup state with native outside-click and Escape dismissal. */
  function syncPopupButtons() {
    for (const [collection, id] of Object.entries(popupIds)) {
      const open = document.getElementById(id)?.matches(":popover-open") || false;
      document.querySelectorAll(`[popovertarget="${id}"][data-shortcut-launcher]`).forEach((button) => button.setAttribute("aria-expanded", String(open)));
      const popup=document.getElementById(id),trigger=document.querySelector(`[popovertarget="${id}"][data-shortcut-launcher]`)||document.querySelector("[data-shortcut-launcher]");
      if(open&&popup&&trigger&&innerWidth>760)popup.style.setProperty("--shortcut-popover-top",`${Math.max(72,Math.min(trigger.getBoundingClientRect().top,innerHeight-popup.offsetHeight-12))}px`);
      if (open) document.querySelector("#mobile-shortcuts-toggle")?.setAttribute("aria-expanded", "true");
    }
    if (!Object.values(popupIds).some((id) => document.getElementById(id)?.matches(":popover-open"))) document.querySelector("#mobile-shortcuts-toggle")?.setAttribute("aria-expanded", "false");
  }

  /** Closes native popovers before navigating to a workspace item. */
  function closePopovers() { for (const id of Object.values(popupIds)) { const popup = document.getElementById(id); if (popup?.matches(":popover-open")) popup.hidePopover(); } }

  /**
   * Renders current recent projects/notes directly and Starred/Recent as compact popup launchers.
   * The project target container remains available to existing drag-and-drop import handlers.
   */
  function renderSidebar() {
    const openPopup = Object.keys(popupIds).find((collection) => document.getElementById(popupIds[collection])?.matches(":popover-open"));
    if (openPopup) closePopovers();
    applyNavigation(); const host = document.querySelector("#workspace-shortcuts");
    if (host) {
      const state = getState(), recent = shortcutReferences(state, "recent");
      const projects = recent.filter((item) => item.kind === "project").slice(0, 3);
      if (!projects.length) projects.push(...state.projects.slice(0, 3).map((item) => ({ kind: "project", id: item.id })));
      const notes = recent.filter((item) => item.kind === "note").slice(0, 3);
      host.innerHTML = `<div class="workspace-shortcut-launchers"><button data-shortcut-launcher popovertarget="${popupIds.starred}" aria-label="Open starred items" aria-expanded="false" title="Starred items"><span aria-hidden="true">☆</span><span class="workspace-shortcut-label">Starred</span></button></div><details class="workspace-project-shortcuts" id="shortcut-projects" ${preferences.projectsExpanded ? "open" : ""}><summary><span class="workspace-section-chevron" aria-hidden="true">›</span><span>Recent</span><span class="workspace-project-count">${state.projects.length}</span></summary><div class="workspace-sidebar-subheading">Projects</div><div id="project-shortcuts">${projects.map((item) => itemRow(item)).join("") || '<p class="workspace-sidebar-empty">No projects yet.</p>'}</div><div class="workspace-recent-notes"><div class="workspace-sidebar-subheading">Notes</div>${notes.map((item) => itemRow(item)).join("") || '<p class="workspace-sidebar-empty">Open a note to pin its recent shortcut here.</p>'}</div></details>`;
    }
    renderPopover("starred"); renderPopover("recent");
    if (openPopup) document.getElementById(popupIds[openPopup])?.showPopover();
    syncPopupButtons();
  }

  /**
   * Records an actual valid visit, bounded to 20 unique identities, without triggering recursive host rendering.
   * @param {string} kind Item kind.
   * @param {string} id Item ID.
   * @returns {boolean} Whether the visit was saved.
   */
  function record(kind, id) {
    const state = getState(), next = recentShortcutRecords(state, kind, id); if (!next) return false;
    const previous = state.recent; state.recent = next;
    try { if (save() === false) throw Error("Storage unavailable"); }
    catch { if (previous === undefined) delete state.recent; else state.recent = previous; onNotice("Could not save recent items. Your workspace content is unchanged."); return false; }
    return true;
  }

  /**
   * Toggles an item's persistent star, reverting the exact previous state on storage failure.
   * @param {string} kind Item kind.
   * @param {string} id Item ID.
   * @returns {boolean} Whether the change was saved.
   */
  function toggleStar(kind, id) {
    const state = getState(), next = toggledShortcutRecords(state, kind, id); if (!next) { onNotice("That item is no longer available."); return false; }
    const previous = state.starred; state.starred = next.records;
    try { if (save() === false) throw Error("Storage unavailable"); }
    catch { if (previous === undefined) delete state.starred; else state.starred = previous; onNotice("Could not save starred items. The change was undone."); return false; }
    const focused=document.activeElement,fromPopup=focused?.closest(".workspace-shortcut-popover")?.id;
    onChange();
    if(fromPopup){const popup=document.getElementById(fromPopup);(popup?.querySelector(`[data-shortcut-star-kind="${CSS.escape(kind)}"][data-shortcut-id="${CSS.escape(id)}"]`)||popup?.querySelector("button"))?.focus({preventScroll:true});}
    onNotice(next.added ? "Added to Starred." : "Removed from Starred."); return true;
  }

  /**
   * Renders the deliberate View all destination rather than opening a full page for ordinary popup access.
   * @param {string} collection starred or recent.
   * @returns {string} Current collection page.
   */
  function renderCollection(collection = "starred") {
    const selected = collection === "recent" ? "recent" : "starred", state = getState(), records = shortcutReferences(state, selected);
    return `<section class="page-heading"><div class="eyebrow">WORKSPACE SHORTCUTS</div><h1>${selected === "starred" ? "Starred" : "Recent"}</h1><p>${selected === "starred" ? "Your saved projects, notes and conversations." : "The last 20 projects, notes and conversations you opened."}</p></section><section class="workspace-shortcut-collection" aria-label="${selected === "starred" ? "All starred items" : "Recent items"}">${records.length ? records.map((record) => { const item = resolveShortcut(state, record); const time = selected === "recent" ? `<time datetime="${new Date(record.openedAt).toISOString()}">${esc(new Date(record.openedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))}</time>` : `<span class="workspace-shortcut-type">${esc(item.type)}</span>`; return `<div class="workspace-shortcut-collection-row">${itemRow(record, true)}${time}</div>`; }).join("") : `<div class="workspace-shortcut-empty"><h2>${selected === "starred" ? "Nothing starred yet" : "No recent items yet"}</h2><p>${selected === "starred" ? "Use a star on a project, note or conversation to save it here." : "Open a project, note or conversation to build your recent history."}</p><a href="${address.href("/projects")}">Browse projects</a></div>`}</section>`;
  }

  /** Routes only module-owned controls, leaving the host's existing global actions untouched. @param {MouseEvent} event User click. */
  function clicked(event) {
    if (event.target.closest("#sidebar-toggle")) { event.preventDefault(); setNavigation({ ...preferences, collapsed: !preferences.collapsed }); return; }
    if (event.target.closest("#mobile-shortcuts-toggle")) return;
    const switcher = event.target.closest("[data-shortcut-popup]");
    if (switcher) { event.preventDefault(); closePopovers(); document.getElementById(popupIds[switcher.dataset.shortcutPopup])?.showPopover(); return; }
    const star = event.target.closest("[data-shortcut-star-kind]");
    if (star) { event.preventDefault(); toggleStar(star.dataset.shortcutStarKind, star.dataset.shortcutId); return; }
    const link = event.target.closest("[data-shortcut-kind]");
    if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      event.preventDefault(); const item = resolveShortcut(getState(), { kind: link.dataset.shortcutKind, id: link.dataset.shortcutId });
      if (!item) { onNotice("That item is no longer available."); renderSidebar(); return; }
      closePopovers(); onNavigate(item.kind, item.id); return;
    }
    if (event.target.closest("[data-shortcut-collection]")) closePopovers();
  }

  /** Saves an intentional native Projects disclosure change. @param {Event} event Details toggle. */
  function toggled(event) {
    if (event.target.id !== "shortcut-projects" || event.target.open === preferences.projectsExpanded) return;
    if (!setNavigation({ ...preferences, projectsExpanded: event.target.open })) event.target.open = preferences.projectsExpanded;
  }

  document.addEventListener("click", clicked, { signal: listeners.signal });
  document.addEventListener("toggle", toggled, { capture: true, signal: listeners.signal });
  window.addEventListener("resize",syncPopupButtons,{signal:listeners.signal});
  document.querySelector(".sidebar")?.addEventListener("scroll",syncPopupButtons,{signal:listeners.signal});
  applyNavigation();
  return { renderSidebar, record, renderCollection, toggleStar, cleanup: () => { clearTimeout(sidebarMotionTimer); sidebarAnimations.forEach(animation => animation.cancel()); document.documentElement.classList.remove("sidebar-moving"); closePopovers(); listeners.abort(); for (const id of Object.values(popupIds)) document.getElementById(id)?.remove(); } };
}

