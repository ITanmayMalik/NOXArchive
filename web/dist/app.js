import {bindVoiceTyping} from "./features/voice-typing.js";
import {bindTaskPoints} from "./features/task-points.js";
import {bindCalendarTransfer} from "./features/calendar-transfer.js";
import {bindProjectCalendar} from "./features/project-calendar.js";
import {openImportEntry} from "./features/import-entry.js";
import {bindFaqNavigation} from "./features/legal/faq-navigation.js";
import {readThemePreference,saveThemePreference,THEME_STORAGE_KEY} from "./features/theme-preference.js";
import {bindNoteManagement} from "./features/notes/note-management.js";
import {
  load,
  save,
  esc,
  id,
  statuses,
  projectAssignees,
  normalizeAssignee,
  initials,
} from "./store.js";
import { icon } from "./icons.js";
import { home, projects } from "./features/overview.js";
import { chats } from "./features/chats.js";
import { morphInto } from "./features/dom-morph.js";
import { bindAuthPage } from "./features/auth-page.js";
import { bindGithubView } from "./features/github/github-view.js";
import { work, insights, project,visibleWorkTasks,changeTaskStatuses } from "./features/work.js";
import { renderDocument, bindDocumentEditor } from "./features/documents.js";
import { ensureTaskKeys, allocateTaskKey, moveTask } from "./features/task-movement.js";
import { bindDragAndDrop } from "./features/drag-drop.js";
import { showImportDialog } from "./features/import-dialog.js";
import {bindResizablePanels} from "./features/resizable-panels.js";
import {createDriveSettings} from "./features/drive-settings.js";
import {openAccountSettings} from "./features/account-settings.js";
import {renderChatDetails} from "./features/chat-details.js";
import {cropProfilePhoto} from "./features/profile-crop.js";
import {createWorkspaceShortcuts} from "./features/workspace-shortcuts.js";
import {bindProjectActions} from "./features/project-actions.js";
import {bindProjectSettings} from "./features/project-settings.js";
import {bindProjectClassification} from "./features/project-classification.js";
import {classificationFields,resolveClassification} from "./features/work-classification.js";
import {selectedProjectSprint} from "./features/work-selection.js";
import {bindCommandPalette} from "./features/command-palette.js";
import {bindDemoMode,demoFromUrl,enterDemo,exitDemo} from "./features/demo-mode.js";
import {demoActive} from "./features/cloud/account-session.js";
import {bindInteractionCraft,animateScreen} from "./features/interaction-craft.js";
import {ensureMessageIds,bindChatInteractions} from "./features/chat-interactions.js";
import {createNavigationMemory} from "./features/navigation-memory.js";
import {routeTransition,issueTransition} from "./features/view-motion.js";
import {mutationKey,markCommitted,wasCommitted} from "./features/mutation-keys.js";
import {openProjectCreate} from "./features/project-create.js";
import {moveTaskToSprint} from "./features/sprint-movement.js";
import {recordReversal} from "./features/record-reversal.js";
import {bindMessageActions,positionMessageMenu} from "./features/message-actions.js";
import {observeMessageReceipts} from "./features/message-receipts.js";
import {documentLibrary} from "./features/document-library.js";
import {currentPlan,assertPlanTransition,assertProjectCapacity,assertAccountFeature} from "./features/plans.js";
import {plansScreen,planGate,bindPlanScreens} from "./features/plan-screens.js";
import {bindSurfacePreferences} from "./features/surface-preferences.js";
import {bindWorkSorting} from "./features/work-sorting.js";
import {bindTaskAssignees} from "./features/task-assignees.js";
import {bindBulkActions} from "./features/work-bulk-actions.js";
import {bindAccessibility} from "./features/accessibility.js";
import {isClosedSprintTask} from "./features/project-management.js";
import {workspaceUpdates} from "./features/workspace-updates.js";
import {bindNotificationCenter} from "./features/notification-center.js";
import {mountAppDownload} from "./features/app-download.js";
import {createWebVault} from "./features/vault/vault-controller.js";
import {reconcileVaultStorage} from "./features/vault/vault-storage.js";
import {createAccountConnection} from "./features/cloud/account-connection.js";
import {accountWorkspaceHost,reconcileAccountStorage} from "./features/cloud/workspace-host.js";
import {redrawCloudUpdate} from "./features/cloud/cloud-motion.js";
import {syncLabel} from "./features/cloud/auth-view.js";
import {clearNoteDrafts} from "./features/note-comments.js";
import {canManageLocalProject} from "./features/cloud/project-ownership.js";
import {signedInAccount} from "./features/cloud/account-session.js";
import {
  profilePhoto,
  profilePhotoEditor,
} from "./features/profile.js";
demoFromUrl();
let state = ensureTaskKeys(load());
state.theme=readThemePreference(state.theme);
const migratedMessages=ensureMessageIds(state);
let committedState=structuredClone(state);
const ui = {
  chatTab: "project",
  channel: "p1",
  chatQuery: "",
  workView: "board",
  projectFilter: "",
  workQuery: "",
  projectQueries: {},
  mobileThread: false,
  chatDrafts: {},
  selectedTasks: [],
  sprintId: "",
  docQuery: "",
  insightsProject: "",
  insightsMetric: "points",
};
const main = document.querySelector("#main"),
  modal = document.querySelector("#modal");
let undo = null;
let photoOperation = 0;
let documentCleanup = null;
let receiptCleanup = null;
let panelResizing = null;
let driveSettings = null;
let shortcuts = null;
let craft=null,palette=null,navigation=null;
let centers=null;
let webVault=null;
let accountConnection=null;
let lastVisit = "";
let renderedHash = location.hash || "#home";
const destinations = [
  ["home", "Home"],
  ["projects", "Projects"],
  ["docs", "Docs"],
  ["insights", "Insights"],
  ["chats", "Chats"],
];
/** Announces a necessary result or recoverable change. @param {string} message Specific visible result. @param {Function|null} action Optional reversal. @param {object} details Undo label and completion text. */
function toast(message, action = null, details = {}) {
  undo = action ? {action,label:details.label || "Undo",done:details.done || `Undid: ${message}`} : null;
  document.querySelector("#toast").innerHTML =
    `<span>${esc(message)}</span>${action ? `<button data-action="undo" aria-label="${esc(`${undo.label}: ${message}`)}">${esc(undo.label)}</button><button class="toast-dismiss" data-action="dismiss-toast" aria-label="Dismiss notification">${icon("close")}</button>` : ""}`;
  document.querySelector("#toast").classList.add("visible");
  craft?.announceToast(action?8000:3000,()=>{undo=null;document.querySelector('[data-action="undo-import"]')?.setAttribute("disabled","");});
}
/** Saves the current local state and reports storage errors. @returns {boolean} Save result. */
function persist() {
  try{reconcileVaultStorage(committedState,state);reconcileAccountStorage(committedState,state);assertPlanTransition(committedState,state);}catch(error){toast(error.message);return false;}
  const previousActivity=state.activity;
  state.activity=workspaceUpdates(committedState,state);
  const ok = save(state);
  if(!ok){if(previousActivity===undefined)delete state.activity;else state.activity=previousActivity;}
  if(ok){const photoChanged=committedState.profilePhoto!==state.profilePhoto;committedState=structuredClone(state);accountConnection?.localSaved();if(photoChanged)void accountConnection?.savePhoto(state.profilePhoto).catch(()=>toast("Your photo is saved here; the account photo update could not be completed."));}
  centers?.refresh();
  if (!ok)
    toast(
      "Browser storage is full or unavailable. Changes may not survive a refresh.",
    );
  return ok;
}
/** Returns the active destination and optional identity. @returns {Array<string>} Route parts. */
function route() {
  return (location.hash.slice(1) || "home").split("/").map(segment=>{try{return decodeURIComponent(segment);}catch{return segment;}});
}
/** Renders navigation and the selected feature. */
function render() {
  if (documentCleanup?.() === false) {
    history.replaceState(null, "", renderedHash);
    toast("This document has unsaved changes. Resolve the save warning or copy your text before leaving.");
    return false;
  }
  documentCleanup = null;
  navigation?.capture();
  document.documentElement.dataset.theme = state.theme;
  saveThemePreference(state.theme);
  const [page, key, section] = route();
  webVault?.prepareRoute(page,key,section);
  if(page==="chats"&&key&&[...state.projects,...(state.groupChats||[]),...state.directs].some(item=>item.id===key)){ui.channel=key;ui.chatTab=state.directs.some(item=>item.id===key)?"direct":"project";ui.mobileThread=true;}else if(page==="chats"&&!key)ui.mobileThread=false;
  const workUi=workContext();
  const available=new Set(visibleWorkTasks(state,workUi).map(task=>task.id));
  ui.selectedTasks=(page==="work"||(page==="project"&&["backlog","sprint"].includes(section)))?ui.selectedTasks.filter(id=>available.has(id)):[];
  document.body.classList.toggle("has-work-selection",ui.selectedTasks.length>0);
  document.body.dataset.view = page==="chats"&&!currentPlan().chats?"upgrade":page;
  document.body.classList.toggle(
    "active-mobile-thread",
    page === "chats" && currentPlan().chats && ui.mobileThread,
  );
  const active = page === "note" ? "docs" : page === "project" ? "projects" : page;
  for (const target of ["#main-nav", "#mobile-nav"])
    document.querySelector(target).innerHTML = destinations.filter(([name])=>target!=="#mobile-nav"||name!=="docs")
      .map(
        ([name, label]) =>
          `<a href="#${name}" aria-label="${label}" title="${label}" ${name === active ? 'aria-current="page"' : ""}>${icon(name==="docs"?"note":name)}<span>${label}</span></a>`,
      )
      .join("");
  document.querySelector("#theme-toggle").innerHTML = icon(
    state.theme === "dark" ? "sun" : "moon",
  );
  document.querySelector("#breadcrumb").textContent =
    page === "project" ? "Projects" : "Workspace";
  document.querySelector("#breadcrumb").href=page==="project"?"#projects":"#home";
  document.querySelector("#page-name").textContent =
    destinations.find((d) => d[0] === active)?.[1] || "Projects";
  const nextHtml =
    page === "home"
      ? home(state)
      : page === "plans" ? plansScreen(state) : page === "docs" ? documentLibrary(state,ui.docQuery) : page === "projects"
        ? projects(state)
        : page === "work"
          ? work(state, ui)
          : page === "insights"
            ? insights(state,{projectFilter:ui.insightsProject,metric:ui.insightsMetric})
            : page === "chats"
              ? (currentPlan().chats?chats(state, ui):planGate("Chats need Premium or above"))
              : page === "project"
                ? project(state, key,{...workUi,selectedTasks:ui.selectedTasks})
                : page === "note"
                  ? renderDocument(state, key)
                  : ["starred","recent"].includes(page)?shortcuts.renderCollection(page):home(state);
  if (page === "chats" && main.dataset.renderedPage === "chats") morphInto(main, nextHtml); else main.innerHTML = nextHtml;
  main.dataset.renderedPage = page;
  if(page==="plans")document.querySelector("#page-name").textContent="Plans";
  if(page==="starred"||page==="recent")document.querySelector("#page-name").textContent=page==="starred"?"Starred":"Recent";
  const visit=["project","note"].includes(page)?[page,key]:page==="chats"&&currentPlan().chats?["chat",ui.channel]:null;
  if(visit&&visit.join(":")!==lastVisit){lastVisit=visit.join(":");shortcuts.record(...visit);}
  if(!visit)lastVisit="";
  shortcuts.renderSidebar();
  main.querySelectorAll("[data-indeterminate]").forEach(input=>input.indeterminate=input.dataset.indeterminate==="true");
  document.title = `${document.querySelector("#page-name").textContent} · NOX Archive`;
  const photo = profilePhoto(state.profilePhoto);
  const displayName=state.profile?.displayName || "You";
  for (const avatar of document.querySelectorAll(".avatar.mine")) {
    avatar.innerHTML = photo ? `<img src="${photo}" alt="">` : esc(initials(displayName));
  }
  document.querySelector(".profile strong").textContent=displayName;
  document.querySelector(".profile small").textContent=signedInAccount()?"Account & settings":"Saved on this device";
  main.querySelectorAll(".message.own .message-meta strong").forEach(label=>label.textContent=displayName);
  if (page === "chats" && currentPlan().chats) {
    const scroll = document.querySelector("#message-scroll");
    if(scroll)scroll.scrollTop = scroll.scrollHeight;
    const composer = document.querySelector("#message-body");
    const channel = document.querySelector('#message-form input[name="channel"]')?.value;
    if(composer){composer.value = ui.chatDrafts[channel] || "";resizeComposer(composer);const previousDraft=navigation?.draft(channel);if(previousDraft?.text===composer.value)composer.setSelectionRange(previousDraft.start,previousDraft.end);}
  }
  main.dataset.importProject = importContext() || "";
  if (page === "note") documentCleanup = bindDocumentEditor({state, save: persist, onStatus: toast});
  panelResizing?.refresh();
  renderedHash = location.hash || "#home";
  navigation?.restore();
  receiptCleanup?.();receiptCleanup=page==="chats"?observeMessageReceipts({getState:()=>state,save:persist}):null;
  if(page==="chats")positionMessageMenu();
  centers?.refresh();
  accountConnection?.paintStatus();main.querySelectorAll('[data-account-sync-label]').forEach(element=>element.textContent=syncLabel());
  accountConnection?.routeChanged();
}
/** Opens an accessible native dialog. @param {string} title Dialog heading. @param {string} body Dialog form content. */
function dialog(title, body) {
  webVault?.beforeDialog();
  modal.classList.remove("command-palette");
  modal.innerHTML = `<div class="modal-heading"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" data-action="close-modal" aria-label="Close dialog">${icon("close")}</button></div>${body}`;
  modal.showModal();
  craft?.prepareDialog(modal);
  modal.querySelector("input,textarea,select")?.focus({preventScroll:true});
}
/** Builds an editable task form. @param {object|null} task Existing task. @param {string} status Initial workflow status. @param {string} due Suggested due date for new work. */
function taskDialog(task = null, status = "Not started", due = "", parentId = "") {
  if(isClosedSprintTask(state,task)){dialog("Completed sprint work",`<h3>${esc(task.title)}</h3><p>This work item belongs to a completed sprint and is read-only to preserve its history.</p><p>${esc(task.key)} · ${esc(task.status)} · ${task.points} story points · ${esc(task.assignee||"Unassigned")}</p>`);return;}
  const parentStory = state.tasks.find((item) => item.id === (task?.parent || parentId) && !item.parent);
  const projectId = parentStory?.project || task?.project || importContext() || ui.projectFilter || state.projects[0]?.id;
  const canDelete=canManageLocalProject(state.projects.find(project=>project.id===projectId));
  dialog(
    task ? (parentStory ? "Task details" : "Work item details") : parentStory ? "Add task" : "Create work item",
    `<form id="task-form" data-id="${task?.id || ""}"><label>${parentStory ? "Task name" : "Work item name"}<input name="title" required maxlength="180" value="${esc(task?.title || "")}" placeholder="What needs to happen?"></label><label>Project<select name="project">${state.projects.map((p) => `<option value="${p.id}" ${projectId === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label><div class="form-two"><label>Status<select name="status">${statuses.map((s) => `<option ${(task?.status || status) === s ? "selected" : ""}>${s}</option>`).join("")}</select></label><label>Story points<input type="number" name="points" min="0" max="999" step="1" required value="${task?.points ?? 3}"></label></div>${parentStory ? `<input type="hidden" name="parent" value="${esc(parentStory.id)}"><p class="task-parent-note">Task under <strong>${esc(parentStory.key || "")} ${esc(parentStory.title)}</strong></p>` : `<div class="form-two" id="task-classification">${classificationFields(state, projectId, task)}</div>`}<label>Due date <span class="muted">(optional)</span><input name="due" type="date" value="${esc(task?.due || due)}"></label><label>Assignee<select name="assignee">${assigneeOptions(projectId, task?.assignee || "Unassigned")}</select></label><div class="modal-actions">${task && canDelete ? '<button type="button" class="text-link danger" data-action="delete-task" data-id="' + task.id + '">Delete work item</button>' : ""}<button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary">${task ? "Save changes" : parentStory ? "Add task" : "Create work item"}</button></div></form>`,
  );
}

/**
 * Builds the member-only dropdown for a project and normalizes a stale selection.
 * @param {string} projectId Selected project.
 * @param {string} selected Requested assignee name.
 * @returns {string} Safe option markup.
 */
function assigneeOptions(projectId, selected) {
  const normalized = normalizeAssignee(state, projectId, selected);
  return projectAssignees(state, projectId)
    .map(
      (name) =>
        `<option ${name === normalized ? "selected" : ""}>${esc(name)}</option>`,
    )
    .join("");
}
/** Runs delegated UI commands. @param {Event} event Click event. */
function click(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action,
    key = button.dataset.id;
  if(action==="dismiss-toast"){undo=null;craft.dismissToast();main.focus({preventScroll:true});return;}
  if(action==="view-plans"){modal.close();location.hash="plans";return;}
  if(["new-message","open-chat","project-chat","message-person","chat-info"].includes(action)&&!currentPlan().chats){dialog("Upgrade your workspace",planGate("Chats need Premium or above"));return;}
  if(["new-message","message-person"].includes(action)){try{assertAccountFeature("directMessages");}catch(error){toast(error.message);return;}}
  if(action==="new-project"){try{assertProjectCapacity(state);}catch(error){dialog("Project limit reached",`<p>${esc(error.message)}</p><button class="button primary" data-action="view-plans">View plans</button>`);return;}}
  if (action === "import-files") {
    if(route()[0]==="note"&&render()===false)return;
    const destination=importContext();
    openImportEntry({openDialog:dialog,onFiles:(files,failures=[])=>requestImport(files,destination,failures),connected:()=>driveSettings?.connected(),onDrive:()=>driveSettings.pickImport(),onConnections:()=>accountSettings("connections")});
  }
  if (action === "search-workspace") palette.open();
  if (action === "search-result") {
    if(button.dataset.kind!=="task")modal.close();
    if (button.dataset.kind === "task") openIssue(state.tasks.find(task => task.id === key),null);
    else if (button.dataset.kind === "chat") {
      ui.chatTab = state.directs.some(d => d.id === key) ? "direct" : "project";
      ui.channel = key;
      ui.mobileThread = true;
      location.hash = "chats/"+key;
    } else location.hash = `${button.dataset.kind}/${key}`;
  }
  if (action === "navigate") {modal.close();location.hash = key;}
  if (action === "theme") {
    state.theme = state.theme === "dark" ? "light" : "dark";
    persist();
    render();
  }
  if (action === "new-project")openProjectCreate({getState:()=>state,openDialog:dialog,save:persist,onNotice:toast,onCreated:project=>{modal.close();location.hash=`project/${project.id}/summary`;toast(project.pendingInvites.length?`Project created. ${project.pendingInvites.length} email invitations saved as pending.`:"Project created.");}});
  if (action === "open-project") location.hash = "project/" + key;
  if (action === "new-task") {
    if (!state.projects.length) {
      toast("Create a project first.");
      return;
    }
    taskDialog(null, statuses[button.dataset.status] || "Not started");
  }
  if (action === "new-subtask") {
    const story = state.tasks.find((t) => t.id === key);
    if (!story || story.parent) return;
    taskDialog(null, "Not started", "", story.id);
  }
  if (action === "edit-task") openIssue(state.tasks.find((t) => t.id === key),button);
  if (action === "work-view") {
    ui.workView = key;
    routeTransition(()=>{render();animateScreen(main);});
  }
  if (action === "project-work") {
    ui.projectFilter = key;
    location.hash = "work";
  }
  if (action === "project-chat") {
    ui.chatTab = "project";
    ui.channel = key;
    location.hash = "chats/"+key;
  }
  if (action === "chat-tab") {
    ui.chatTab = key;
    ui.channel =
      key === "direct" ? state.directs[0]?.id : (state.groupChats?.[0]||state.projects[0])?.id;
    ui.chatQuery = "";
    ui.mobileThread = false;
    if(route()[1])history.replaceState({...history.state,bulletinIssue:undefined},"","#chats");
    render();
  }
  if (action === "open-chat") {
    ui.channel = key;
    ui.mobileThread = true;
    if(location.hash==="#chats/"+key)render();else location.hash="chats/"+key;
  }
  if (action === "chat-back") {
    ui.mobileThread = false;
    if(history.state?.bulletinPreviousHash==="#chats")history.back();else location.hash="chats";
  }
  if (action === "new-message") {
    dialog(
      "Start a conversation",
      `<p class="muted">Choose a teammate from this local preview.</p><div class="people-picker">${state.directs
        .map(
          (d) =>
            `<button class="conversation" data-action="message-person" data-id="${d.id}"><span class="avatar ${d.color}">${d.name
              .split(" ")
              .map((n) => n[0])
              .join(
                "",
              )}</span><span><strong>${esc(d.name)}</strong><small>${esc(d.role)}</small></span></button>`,
        )
        .join("")}</div>`,
    );
  }
  if (action === "message-person") {
    modal.close();
    ui.chatTab = "direct";
    ui.channel = key;
    ui.mobileThread = true;
    location.hash="chats/"+key;
  }
  if (action === "chat-info") {
    dialog("Chat info",renderChatDetails(state,button.dataset.id||ui.channel));
  }
  if (action === "new-note") {
    if(button.dataset.createdNoteId){location.hash="note/"+button.dataset.createdNoteId;return;}
    const operation=mutationKey(button,{project:key||"",type:"note"}),n = { id: operation,clientMutationId:operation, project: key||"", author: state.profile?.displayName || "You", body: "" };
    state.notes.push(n);
    if(!persist()){state.notes=state.notes.filter(item=>item.id!==n.id);return;}button.dataset.createdNoteId=n.id;
    location.hash = "note/" + n.id;
  }
  if (action === "open-note") location.hash = "note/" + key;
  if (action === "close-modal") modal.close();
  if ((action === "undo" || action === "undo-import") && undo) {
    const pending=undo, before=structuredClone(state);
    if (action === "undo-import") modal.close();
    if(pending.action()===false)return;
    if(!persist()){state=before;render();toast("Could not save the reversal. The original change is still applied.");return;}
    render();
    toast(pending.done);
  }
  if (action === "delete-task") {
    const removed=state.tasks.find(task=>task.id===key);if(!removed)return;
    if(!canManageLocalProject(state.projects.find(project=>project.id===removed.project))){toast("Only the project owner can delete work items. Ask the owner to remove this work item.");return;}
    if(isClosedSprintTask(state,removed)){toast("Completed sprint work is read-only.");return;}
    const old = structuredClone(state.tasks), index=state.tasks.findIndex(task=>task.id===key);
    state.tasks = state.tasks.filter((t) => t.id !== key).map((t) => t.parent === key ? (({parent, ...rest}) => ({...rest, type: "Story"}))(t) : t);
    if(!persist()){state.tasks=old;return;}
    modal.close();
    render();
    toast(`Deleted ${removed.key}: ${removed.title}.`, () => {if(!state.tasks.some(task=>task.id===key))state.tasks.splice(Math.min(index,state.tasks.length),0,structuredClone(removed));}, {label:"Restore work item",done:`Restored ${removed.key}: ${removed.title}.`});
  }
  if(action==="vault"){const projectId=key||importContext()||state.projects[0]?.id;location.hash=projectId?`project/${encodeURIComponent(projectId)}/vault`:"projects";return;}
  if (action === "settings") accountSettings();
  if (action === "toggle-star") {
    if(route()[0]==="note"&&render()===false)return;
    shortcuts.toggleStar(button.dataset.kind,key);
    main.querySelector(`[data-action="toggle-star"][data-kind="${CSS.escape(button.dataset.kind)}"][data-id="${CSS.escape(key)}"]`)?.focus({preventScroll:true});
  }
  if(action==="project-team")dialog("Project team",renderChatDetails(state,key));
  if(action==="view-sprint"){event.preventDefault();ui.sprintId=key;ui.selectedTasks=[];location.hash=`project/${button.dataset.project}/sprint`;render();}
  if(action==="clear-task-selection"){ui.selectedTasks=[];render();}
  if(action==="apply-bulk-status")commitStatuses(ui.selectedTasks,main.querySelector("#bulk-status").value);
  if (action === "recrop-profile-photo") {
    const photo=profilePhoto(state.profilePhoto),field=modal.querySelector("#profile-photo-file");
    if(photo&&field){const bytes=Uint8Array.from(atob(photo.split(",")[1]),character=>character.charCodeAt(0)),transfer=new DataTransfer();transfer.items.add(new File([bytes],"Current profile photo.jpg",{type:"image/jpeg"}));field.files=transfer.files;changeProfilePhoto(field);}
  }
  if (action === "about") {
    dialog(
      "About NOX Archive",
      `<p><strong>A clear place for the work ahead.</strong></p><p>Documents, tasks and conversations in one calm workspace, by The NOX Projects.</p><div class="preview-notice"><p>Guest work stays on this device. Sign in to sync your account workspace between web and Android. Importing guest work is always your choice.</p><p>Google Drive is an optional connection for importing and exporting selected files. Encrypted vault access requires an eligible account and security setup.</p></div>`,
    );
  }
  if (action === "remove-profile-photo") {
    photoOperation++;
    const previous = state.profilePhoto;
    state.profilePhoto = null;
    if (!persist()) {
      state.profilePhoto = previous;
      return;
    }
    modal.querySelector(".profile-photo-settings").outerHTML =
      profilePhotoEditor(null,initials(state.profile?.displayName||"You"));
    render();
    toast("Profile photo removed from this browser.");
  }
}

/**
 * Processes an uploaded identity photo and updates existing own-message badges.
 * @param {HTMLInputElement} field Local image-file input.
 * @returns {Promise<void>} Completes after normalization and a successful local save.
 */
async function changeProfilePhoto(field) {
  const file = field.files?.[0];
  if (!file) return;
  const request = ++photoOperation;
  const status = modal.querySelector("#profile-photo-status");
  field.disabled = true;
  status.textContent = "Preparing your photo…";
  try {
    const photo = await cropProfilePhoto(file);
    if (!photo) {status.textContent="Photo unchanged.";return;}
    if (request !== photoOperation) return;
    const previous = state.profilePhoto;
    state.profilePhoto = photo;
    if (!persist()) {
      state.profilePhoto = previous;
      throw Error(
        "Your photo could not be saved. Browser storage is full or unavailable.",
      );
    }
    if (modal.open)
      modal
        .querySelector(".profile-photo-settings")
        ?.replaceWith(
          document
            .createRange()
            .createContextualFragment(profilePhotoEditor(photo)),
        );
    render();
    toast("Profile photo saved on this browser.");
  } catch (error) {
    if (request === photoOperation && status.isConnected)
      status.textContent = error.message || "Could not process this photo.";
  } finally {
    if (field.isConnected) {
      field.disabled = false;
      field.value = "";
    }
  }
}
/** Validates and applies forms, persisting only local demo content. @param {SubmitEvent} event Submitted form. */
function submit(event) {
  event.preventDefault();
  const form = event.target,
    data = new FormData(form);
  if(wasCommitted(form))return;
  if(!form.checkValidity()){form.reportValidity();return;}
  if (form.id === "task-form") {
    if(isClosedSprintTask(state,state.tasks.find(task=>task.id===form.dataset.id))){toast("Completed sprint work is read-only.");return;}
    if(!data.get("title").trim()){craft.feedback(form.elements.title,"Enter a work item title.");return;}
    const points = Number(data.get("points"));
    if (!Number.isInteger(points) || points < 0 || points > 999) return;
    const previous = structuredClone(state.tasks);
    const task = {
      id: form.dataset.id || mutationKey(form,Object.fromEntries(data)),
      clientMutationId:mutationKey(form,Object.fromEntries(data)),
      key: state.tasks.find(item => item.id === form.dataset.id)?.key || allocateTaskKey(state),
      title: data.get("title").trim(),
      project: data.get("project"),
      status: data.get("status"),
      points,
      due: String(data.get("due")||""),
      assignee: normalizeAssignee(
        state,
        data.get("project"),
        data.get("assignee"),
      ),
      ...resolveClassification(state, data.get("project"), data.get("type"), data.get("epic"), state.tasks.find(item => item.id === form.dataset.id)?.type, String(data.get("parent") || ""), form.dataset.id || ""),
    };
    if (!task.epic) delete task.epic;
    if (!task.parent) delete task.parent;
    const index = state.tasks.findIndex((t) => t.id === task.id);
    if (index >= 0) { const merged = { ...state.tasks[index], ...task }; if (!task.epic) delete merged.epic; if (!task.parent) delete merged.parent; state.tasks[index] = merged; }
    else {
      if(route()[0]==="project"&&route()[2]==="sprint"){const sprint=selectedProjectSprint(state,workContext());if(sprint&&sprint.status!=="completed"&&sprint.project===task.project)task.sprintId=sprint.id;}
      state.tasks.push(task);
    }
    const savedTask=state.tasks.find(item=>item.id===task.id);
    const story=savedTask.parent&&state.tasks.find(item=>item.id===savedTask.parent);
    if(story&&!state.sprints?.some(sprint=>sprint.id===savedTask.sprintId&&sprint.status==="completed"))savedTask.sprintId=story.sprintId||"";
    if(savedTask.sprintId&&!state.sprints?.some(sprint=>sprint.id===savedTask.sprintId&&sprint.project===savedTask.project))savedTask.sprintId="";
    if(!persist()){state.tasks=previous;return;}
    markCommitted(form);
    modal.close();
    render();
  }
}
/** Keeps filtered controls focused after a feature re-render. @param {Event} event Input event. */
function input(event) {
  const field = event.target;
  if (field.id === "message-body") {
    ui.chatDrafts[document.querySelector('#message-form input[name="channel"]').value] = field.value;
    resizeComposer(field);
    return;
  }
  let renderNeeded = false;
  if(field.id==="docs-search"){ui.docQuery=field.value;renderNeeded=true;}
  if (field.id === "chat-search") {
    ui.chatQuery = field.value;
    renderNeeded = true;
  }
  if (field.id === "work-search") {
    if(route()[0]==="project")ui.projectQueries[route()[1]]=field.value;else ui.workQuery = field.value;
    renderNeeded = true;
  }
  if (field.id === "project-search") {
    const position = field.selectionStart;
    main.innerHTML = projects(state, field.value);
    const current = document.querySelector("#project-search");
    current.focus();
    current.setSelectionRange?.(position, position);
    return;
  }
  if (renderNeeded) {
    const position = field.selectionStart;
    render();
    const current = document.getElementById(field.id);
    current.focus();
    try {
      current.setSelectionRange(position, position);
    } catch {}
  }
}
document.addEventListener("click", click);
document.addEventListener("submit", submit);
document.addEventListener("input", input);
document.addEventListener("change", (e) => {
  if(e.target.id==="insights-project"){ui.insightsProject=e.target.value;render();document.querySelector("#insights-project").focus({preventScroll:true});}
  if(e.target.id==="insights-metric"){ui.insightsMetric=e.target.value;render();document.querySelector("#insights-metric").focus({preventScroll:true});}
  if(e.target.matches("[data-task-select]")){
    const id=e.target.dataset.taskSelect,allowed=visibleWorkTasks(state,workContext()).filter(task=>!isClosedSprintTask(state,task)).some(task=>task.id===id);
    if(allowed)ui.selectedTasks=e.target.checked?[...new Set([...ui.selectedTasks,id])]:ui.selectedTasks.filter(item=>item!==id);render();
    main.querySelector(`[data-task-select="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  }
  if(e.target.matches("[data-select-visible]")){ui.selectedTasks=e.target.checked?visibleWorkTasks(state,workContext()).filter(task=>!isClosedSprintTask(state,task)).map(task=>task.id):[];render();main.querySelector("[data-select-visible]")?.focus({preventScroll:true});}
  if(e.target.matches("[data-task-status]"))commitStatuses([e.target.dataset.taskStatus],e.target.value);
  if (e.target.id === "workspace-import-files") {
    const selected = [...e.target.files]; e.target.value = "";
    if (selected.length) requestImport(selected, importContext());
  }
  if (e.target.id === "profile-photo-file") changeProfilePhoto(e.target);
  if (e.target.matches('#task-form select[name="project"]')) {
    const assignee = document.querySelector(
      '#task-form select[name="assignee"]',
    );
    assignee.innerHTML = assigneeOptions(e.target.value, assignee.value);
    const existing = state.tasks.find(item => item.id === e.target.form.dataset.id);
    document.querySelector("#task-classification").innerHTML = classificationFields(state, e.target.value, existing && existing.project === e.target.value ? existing : null);
  }
  if (e.target.id === "project-filter") {
    ui.selectedTasks=[];
    ui.projectFilter = e.target.value;
    render();
  }
});
window.addEventListener("hashchange", () => {
  navigation.capture();routeTransition(()=>{if(render()!==false){navigation.enter();navigation.restore(true);animateScreen(main);main.focus({preventScroll:true});if(route()[0]==="chats"&&route()[2])main.querySelector(`[data-message-id="${CSS.escape(route()[2])}"]`)?.scrollIntoView({block:"center"});}});
});
document.addEventListener("keydown", (e) => {
  if (
    e.target.matches('.chat-tabs [role="tab"]') &&
    ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
  ) {
    e.preventDefault();
    const direct =
      e.key === "Home"
        ? false
        : e.key === "End"
          ? true
          : ui.chatTab !== "direct";
    ui.chatTab = direct ? "direct" : "project";
    ui.channel = direct ? state.directs[0]?.id : (state.groupChats?.[0]||state.projects[0])?.id;
    ui.chatQuery = "";
    ui.mobileThread = false;
    render();
    document.querySelector('.chat-tabs [aria-selected="true"]').focus();
  }
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key === "Enter" &&
    e.target.id === "message-body"
  )
    document.querySelector("#message-form").requestSubmit();
});

/** Resizes the native textarea through its rows property, keeping short drafts compact without inline styles. @param {HTMLTextAreaElement} field Message composer. */
function resizeComposer(field) {
  field.rows = 1;
  const style = getComputedStyle(field);
  field.rows = Math.max(1,Math.min(5,Math.ceil((field.scrollHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom))/parseFloat(style.lineHeight))));
}

/** Returns a clear import destination only when a project or its document/filter is already selected. @returns {string|undefined} Contextual project identity. */
function importContext() {
  const [page,key] = route();
  if (page === "project") return key;
  if (page === "note") return state.notes.find(note => note.id === key)?.project;
  if (page === "work") return ui.projectFilter || undefined;
  return undefined;
}

/** Opens the same destination/progress flow for a native file drop and the file picker. @param {Array<File>} files Selected files. @param {string|undefined} project Contextual destination. */
function requestImport(files, project, initialFailures=[]) {
  if (modal.open) return;
  if (route()[0] === "note" && render() === false) return;
  showImportDialog({files, project:project || importContext(), getState:()=>state, openDialog:dialog, onCommit:commitImport,initialFailures});
}

/** Commits imported content atomically to browser storage and offers Undo without removing unrelated records. @param {object} result Validated import records. @param {string} project Destination project. @returns {boolean} Whether all valid records were saved. */
function commitImport(result, project) {
  if (project && !state.projects.some(item => item.id === project)) return false;
  if(!project&&result.tasks.length)return false;
  const notes = result.notes.map(note => ({...note,id:id(),project,author:state.profile?.displayName || "You"}));
  const tasks = result.tasks.map(task => ({...task,id:id(),key:allocateTaskKey(state),project,assignee:normalizeAssignee(state,project,task.assignee),type:"Task"}));
  const noteIds = new Set(notes.map(item => item.id)), taskIds = new Set(tasks.map(item => item.id));
  const remove = () => { state.notes=state.notes.filter(item=>!noteIds.has(item.id));state.tasks=state.tasks.filter(item=>!taskIds.has(item.id)); };
  state.notes.push(...notes); state.tasks.push(...tasks);
  if (!persist()) { remove(); return false; }
  if(!notes.length&&!tasks.length)return true;
  const destination=state.projects.find(item=>item.id===project)?.name||"Personal docs";
  render(); toast(`Imported ${[notes.length?`${notes.length} ${notes.length===1?"note":"notes"}`:"",tasks.length?`${tasks.length} ${tasks.length===1?"task":"tasks"}`:""].filter(Boolean).join(" and ")} into ${destination}.`,remove,{label:"Undo import",done:`Removed this import from ${destination}.`}); return true;
}

/** Persists a drag or keyboard move and preserves the same stable issue key on success and Undo. @param {string} id Work item. @param {string} status Destination status. @param {string|null} beforeId Optional insertion target. */
function commitTaskMove(id,status,beforeId) {
  const previous = structuredClone(state.tasks);
  const original=previous.find(task=>task.id===id);
  if (!moveTask(state,id,status,beforeId)) return;
  state.tasks.find(task=>task.id===id).lastMutationId=crypto.randomUUID();render();
  if (!persist()) { state.tasks=previous;render();return; }
  if(original.status!==status)toast(`${original.key}: ${original.status} → ${status}.`,()=>{state.tasks=state.tasks.map(task=>task.id===id?{...task,status:original.status}:task);},{label:"Undo status",done:`${original.key} restored to ${original.status}.`});
  main.querySelector(`[data-task-id="${CSS.escape(id)}"] button,button[data-task-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}
/** Saves a planning drop optimistically with scoped Undo and storage rollback. @param {string} taskId Work identity. @param {string} sprintId Sprint or empty backlog. @param {string} projectId Owning project. @param {string|null} beforeId Optional row insertion target. */
function commitSprintMove(taskId,sprintId,projectId,beforeId){
  const before=structuredClone(state.tasks),original=before.find(task=>task.id===taskId);
  try{if(!moveTaskToSprint(state,taskId,sprintId,projectId,beforeId))return;}
  catch(error){toast(error.message);return;}
  const moved=state.tasks.find(task=>task.id===taskId);moved.lastMutationId=crypto.randomUUID();
  render();if(!persist()){state.tasks=before;render();return;}
  if((original.sprintId||"")!==sprintId){const target=state.sprints?.find(sprint=>sprint.id===sprintId)?.title||"Backlog",source=state.sprints?.find(sprint=>sprint.id===original.sprintId)?.title||"Backlog",restore=recordReversal({tasks:before},{tasks:structuredClone(state.tasks)});toast(`${moved.key}: ${source} → ${target}.`,()=>restore(state),{label:"Undo sprint move",done:`${moved.key} returned to ${source}.`});}
}
bindDragAndDrop({getState:()=>state,onMove:commitTaskMove,onImport:requestImport,onSprintMove:commitSprintMove});
panelResizing=bindResizablePanels();
/** Returns route-scoped work filters without changing the independent All Works selection. @returns {object} Current project/query context. */
function workContext(){return route()[0]==="project"?{...ui,workQuery:ui.projectQueries[route()[1]]||"",projectFilter:route()[1],projectView:route()[2]||"summary",workView:"list"}:ui;}
/** Applies status changes only to still-visible selected work, with targeted Undo and storage rollback. @param {Array<string>} ids Selected task IDs. @param {string} status Destination status. */
function commitStatuses(ids,status){
  const context=workContext(),visible=new Set(visibleWorkTasks(state,context).filter(task=>!isClosedSprintTask(state,task)).map(task=>task.id)),selected=new Set(ids.filter(id=>visible.has(id)));
  const changed=state.tasks.filter(task=>selected.has(task.id)&&task.status!==status);
  const previous=new Map(changed.map(task=>[task.id,{status:task.status,mutation:task.lastMutationId}]));
  if(!changeTaskStatuses(state,[...selected],status,context.projectFilter||undefined))return;
  const operation=crypto.randomUUID();state.tasks.forEach(task=>{if(previous.has(task.id))task.lastMutationId=operation;});
  const restore=()=>{state.tasks=state.tasks.map(task=>{const old=previous.get(task.id);if(!old)return task;const restored={...task,status:old.status};if(old.mutation===undefined)delete restored.lastMutationId;else restored.lastMutationId=old.mutation;return restored;});};
  const selection=ui.selectedTasks;ui.selectedTasks=[];render();if(!persist()){restore();ui.selectedTasks=selection;render();return;}toast(changed.length===1?`${changed[0].key}: ${previous.get(changed[0].id).status} → ${status}.`:`${changed.length} work items moved to ${status}.`,restore,{label:"Undo status",done:changed.length===1?`${changed[0].key} restored to ${previous.get(changed[0].id).status}.`:`Restored previous statuses for ${changed.length} work items.`});
  (ids.length===1?main.querySelector(`[data-task-status="${CSS.escape(ids[0])}"]`):null)?.focus({preventScroll:true});
  if(document.activeElement===document.body)main.querySelector("[data-select-visible]")?.focus({preventScroll:true});
}
shortcuts=createWorkspaceShortcuts({getState:()=>state,save:persist,onChange:render,onSidebarChange:()=>panelResizing?.refresh(),onNotice:toast,onNavigate:(kind,id)=>{
  if(kind==="chat"){ui.chatTab=state.directs.some(item=>item.id===id)?"direct":"project";ui.channel=id;ui.mobileThread=true;location.hash="chats/"+id;}
  else location.hash=`${kind}/${id}`;
}});
bindProjectActions({getState:()=>state,ui,openDialog:dialog,save:persist,onChange:render,onNotice:toast});
bindProjectSettings({getState:()=>state,openDialog:dialog,save:persist,onChange:render,onNotice:toast});
bindProjectClassification({getState:()=>state,openDialog:dialog,closeDialog:()=>modal.close(),save:persist,onChange:render,onNotice:toast});
/** Opens the account surface while keeping its external connections independently configurable. @param {string} tab Initial account tab. */
function accountSettings(tab="profile") {openAccountSettings({state,openDialog:dialog,save:persist,onChange:render,connectionsHtml:()=>driveSettings.markup(),onConnectionsOpen:()=>driveSettings.prepare()},tab);}
driveSettings=createDriveSettings({getState:()=>state,onImport:(files,failures)=>requestImport(files,undefined,failures),onReopen:()=>accountSettings("connections"),onNotice:toast});
/** Opens a linkable issue overlay and lets native Back return to its underlying board. @param {object} task Existing work item. @param {Element|null} source Origin card for shared snapshots. */
function openIssue(task,source){if(!task)return;navigation.capture();history.pushState({...history.state,bulletinIssue:task.id},"",location.href);issueTransition(source,modal,()=>taskDialog(task));}
window.addEventListener("popstate",()=>{const task=state.tasks.find(item=>item.id===history.state?.bulletinIssue);if(task)taskDialog(task);else if(modal.open&&!document.querySelector(".profile-crop-dialog[open]"))modal.close();});
modal.addEventListener("close",()=>{if(!modal.open&&history.state?.bulletinIssue)history.back();});
navigation=createNavigationMemory();
bindPlanScreens(render,dialog);
bindWorkSorting(render,ui);
bindTaskAssignees({getState:()=>state,save:persist,render,onNotice:toast});
bindTaskPoints({getState:()=>state,save:persist,render,onNotice:toast});
bindVoiceTyping({onNotice:toast});
bindBulkActions({getState:()=>state,ui,getContext:workContext,render,save:persist,onNotice:toast});
bindAccessibility();
webVault=createWebVault({getState:()=>state,save:persist,onChange:render,openDialog:dialog,onNotice:toast});
mountAppDownload();
centers=bindNotificationCenter({getState:()=>state,save:persist,render,onNotice:toast,openTask:id=>openIssue(state.tasks.find(task=>task.id===id),null)});
bindNoteManagement({getState:()=>state,save:persist,render,dialog,notice:toast,flush:()=>{if(documentCleanup?.()===false)return false;documentCleanup=null;return true;}});
bindSurfacePreferences();
craft=bindInteractionCraft({onNotice:toast});
bindDemoMode(toast);
palette=bindCommandPalette({getState:()=>state,openDialog:dialog,onCommand:command=>{if(command==="demo"){if(!demoActive()||confirm("Reset the demo workspace to its starting data?"))enterDemo();}else if(command==="demo-exit"){if(demoActive()&&confirm("Exit the demo and restore your own workspace?"))exitDemo();else if(!demoActive())toast("Demo mode is not on.");}else if(command==="settings")accountSettings();else if(command==="docs")location.hash="docs";else if(command.startsWith("nav:"))location.hash=command.slice(4);else if(["new-project","theme","import-files","project-settings"].includes(command)){const [kind,id]=route();if(command==="project-settings"&&kind!=="project"){toast("Open a project first.");return;}const proxy=document.createElement("button");proxy.dataset.action=command;if(id)proxy.dataset.id=id;proxy.hidden=true;document.body.append(proxy);proxy.click();proxy.remove();}else if(state.projects.length)taskDialog();else toast("Create a project first.");}});
/** Preserves reading position during message actions while following new messages at the bottom. */
function refreshChat(){if(ui.chatMenuId)ui.chatMenuIgnoreScrollUntil=Date.now()+180;const pane=document.querySelector("#message-scroll"),id=document.querySelector('#message-form input[name="channel"]')?.value,top=pane?.scrollTop,preserve=pane&&(pane.scrollHeight-pane.clientHeight-pane.scrollTop>24||ui.chatMenuId);redrawCloudUpdate(render);const current=document.querySelector("#message-scroll");if(preserve&&current&&document.querySelector('#message-form input[name="channel"]')?.value===id)current.scrollTop=top;positionMessageMenu();}
accountConnection=createAccountConnection(accountWorkspaceHost({getState:()=>state,ui,refreshChat,refreshInbox:()=>centers?.refresh(),openDialog:dialog,openSettings:accountSettings,onNotice:toast,onChange:()=>redrawCloudUpdate(render),flush:(force=false)=>documentCleanup?.(force),lock:()=>webVault?.lock(false),lockIfChanged:next=>{if(state.projects.some(project=>(project.vault||"")!==(next.projects.find(item=>item.id===project.id)?.vault||"")))webVault?.lock(false);},replaceState(next,reset){documentCleanup=null;state=ensureTaskKeys(next);state.theme=readThemePreference(state.theme);committedState=structuredClone(state);if(reset){if(modal.open)modal.close();modal.replaceChildren();navigation?.reset();clearNoteDrafts();for(const key of Object.keys(ui))if(/chat.*(Draft|ByChannel|Pending|Retry|Failed|Editing|Reply)|selectedTasks/.test(key))ui[key]=ui[key] instanceof Set?new Set():Array.isArray(ui[key])?[]:{};ui.channel="";ui.chatMenuId=null;ui.chatReplyId=null;ui.chatEditingId=null;ui.selectedTasks=[];undo=null;document.querySelector('#toast').classList.remove('visible');history.replaceState(null,"","#home");}redrawCloudUpdate(render);}}));
bindMessageActions({getState:()=>state,ui,save:persist,onChange:refreshChat,onNotice:toast,openDialog:dialog});
bindChatInteractions({getState:()=>state,ui,save:persist,onChange:refreshChat,onNotice:toast});
if(migratedMessages||state.sprints?.some(sprint=>!sprint.effortHistory?.length))persist();
render();
animateScreen(main);
void accountConnection.start();












/** Applies a shared theme change without rerendering or disturbing an active editor. @param {StorageEvent} event Appearance preference notification. */
function sharedThemeChanged(event){if(event.key!==THEME_STORAGE_KEY)return;const theme=readThemePreference();if(!theme)return;state.theme=theme;document.documentElement.dataset.theme=theme;document.querySelector("#theme-toggle").innerHTML=icon(theme==="dark"?"sun":"moon");}
window.addEventListener("storage",sharedThemeChanged);

bindFaqNavigation();

bindProjectCalendar({ui,render,onTask:due=>taskDialog(null,"Not started",due)});

bindCalendarTransfer({getState:()=>state,persist,render,dialog,toast,ensureKeys:ensureTaskKeys});
bindAuthPage();
bindGithubView();
