import {renderProjectCalendar} from "./project-calendar.js";
import {noteActionsButton} from "./notes/note-management-view.js";
import {renderSprintChart,renderSprintReports} from "./sprint-charts.js";
import {breadcrumbs} from "./breadcrumbs.js";
import { esc, statuses, totals } from "../store.js";
import { icon } from "../icons.js";
import { visibleWorkTasks, selectedProjectSprint } from "./work-selection.js";
import {projectIcon} from "./project-create-data.js";
import {classificationPanel} from "./work-classification.js";
import {renderWebVault} from "./vault/vault-view.js";
import {canManageLocalProject} from "./cloud/project-ownership.js";

const views = [["summary", "Summary"], ["backlog", "Backlog"], ["sprint", "Sprint"], ["calendar", "Calendar"], ["docs", "Docs"], ["vault","Vault"], ["development", "Development"], ["reports", "Reports"]];

/**
 * Checks the persisted navigation model without modifying its records.
 * @param {object} state Workspace state.
 * @param {string} kind Starred resource kind.
 * @param {string} id Resource identity.
 * @returns {boolean} Whether the resource is currently starred.
 */
function isStarred(state, kind, id) {
  return Array.isArray(state.starred) && state.starred.some((entry) => entry.kind === kind && entry.id === id);
}

/**
 * Renders a star action as a separate button, never inside an existing document button.
 * @param {object} state Workspace state.
 * @param {string} kind Resource kind.
 * @param {string} id Resource identity.
 * @param {string} name Resource label.
 * @returns {string} Toggle control.
 */
function star(state, kind, id, name) {
  const active = isStarred(state, kind, id);
  return `<button class="project-star" data-action="toggle-star" data-kind="${kind}" data-id="${esc(id)}" aria-pressed="${active}" aria-label="${active ? "Unstar" : "Star"} ${esc(name)}" title="${active ? "Remove from starred" : "Add to starred"}">${active ? "★" : "☆"}</button>`;
}

/**
 * Produces a project-local route shared by the tabs and summary resources.
 * @param {string} id Project identity.
 * @param {string} view Project section.
 * @returns {string} Hash navigation target.
 */
function projectRoute(id, view) { return `#project/${encodeURIComponent(id)}/${view}`; }

/**
 * Builds an overview from the project's actual current records.
 * @param {object} state Workspace state.
 * @param {object} selected Project record.
 * @returns {string} Summary section.
 */
function summary(state, selected) {
  const tasks = state.tasks.filter((task) => task.project === selected.id);
  const notes = state.notes.filter((note) => note.project === selected.id);
  const points = totals(tasks);
  const sprints = (state.sprints || []).filter((sprint) => sprint.project === selected.id);
  return `<div class="project-summary-grid"><section class="project-workspace-panel"><header><h2>Overview</h2><span>Current workspace</span></header><p>${esc(selected.description || "Keep your team's work and documents together.")}</p><div class="project-summary-stats"><div><strong>${tasks.length}</strong><span>Work items</span></div><div><strong>${notes.length}</strong><span>Documents</span></div><div><strong>${selected.members?.length || 0}</strong><span>Team members</span></div></div></section>
    <section class="project-workspace-panel"><header><h2>Estimated effort</h2><span>Story points</span></header><strong class="project-summary-points">${points.done}<small> / ${points.total} completed</small></strong><progress max="${points.total || 1}" value="${points.done}" aria-label="${points.done} of ${points.total} story points completed"></progress><p>${points.remaining} story points remaining across unfinished work.</p></section>
    <section class="project-workspace-panel"><header><h2>Work by status</h2></header>${statuses.map((status, index) => `<div class="project-status-row"><span class="jira-status jira-status-${index}">${status}</span><strong>${tasks.filter((task) => task.status === status).length}</strong></div>`).join("")}</section>
    ${classificationPanel(state, selected)}
    <section class="project-workspace-panel"><header><h2>Project resources</h2></header><div class="project-resource-links"><a href="${projectRoute(selected.id, "docs")}">${icon("note")}<span><strong>Documents</strong><small>${notes.length} saved ${notes.length === 1 ? "document" : "documents"}</small></span></a><a href="${projectRoute(selected.id, "backlog")}">${icon("work")}<span><strong>Backlog</strong><small>${tasks.filter((task) => task.status !== "Done").length} unfinished work items</small></span></a><a href="${projectRoute(selected.id, "sprint")}">${icon("insights")}<span><strong>Sprints</strong><small>${sprints.length} ${sprints.length === 1 ? "sprint" : "sprints"}</small></span></a><button data-action="project-chat" data-id="${esc(selected.id)}">${icon("chats")}<span><strong>Project chat</strong><small>Open the team conversation</small></span></button></div></section></div>`;
}

/**
 * Renders a file-style document list with author attribution and sibling star controls.
 * @param {object} state Workspace state.
 * @param {object} selected Project record.
 * @returns {string} Document list.
 */
function documents(state, selected) {
  const notes = state.notes.filter((note) => note.project === selected.id);
  return `<div class="project-section-heading"><div><h2>Documents</h2><p>Notes and documentation for this project.</p></div><button class="button primary" data-action="new-note" data-id="${esc(selected.id)}">${icon("plus")} Write a note</button></div>
    <section class="project-document-list" aria-label="Project documents"><div class="project-document-columns" aria-hidden="true"><span>Document</span><span>Owner</span><span>Type</span><span></span></div>${notes.map((note) => {
      const title = note.body?.split("\n")[0] || note.author || "Untitled document";
      const author = note.author === "You" ? state.profile?.displayName || "You" : note.author;
      return `<div class="project-document-entry"><button class="project-document-open" data-action="open-note" data-id="${esc(note.id)}"><span class="project-document-name"><span class="jira-doc-icon">${icon("note")}</span><span><strong>${esc(title)}</strong><small>${esc((note.body || "").replace(/\n/g, " ").slice(0, 125))}</small></span></span><span class="project-document-owner">${esc(author)}</span><span class="project-document-type">Document</span></button>${star(state, "note", note.id, title)}${noteActionsButton(note)}</div>`;
    }).join("") || '<div class="project-workspace-empty"><h3>No documents yet</h3><p>Choose Write a note to start a body-only project document.</p></div>'}</section>`;
}

/**
 * Renders search and current planning records above the complete project backlog.
 * @param {object} state Workspace state.
 * @param {object} selected Project record.
 * @param {object} ui Scoped transient UI.
 * @param {object} renderers Work board/table render functions.
 * @returns {string} Backlog section.
 */
function projectBacklog(state, selected, ui, renderers) {
  const tasks = visibleWorkTasks(state, ui);
  const sprints = (state.sprints || []).filter((sprint) => sprint.project === selected.id);
  return `<div class="project-backlog-toolbar">${workSearch(ui)}${renderers.bulkBar(tasks, ui, state)}<div class="project-heading-actions"><button class="button secondary" data-action="create-sprint" data-id="${esc(selected.id)}">Create sprint</button><button class="button primary" data-action="new-task">${icon("plus")} Create work item</button></div></div>
    <p class="sr-only">Drag work between Backlog and an open sprint. Status and story points stay the same. You can also use each row's Sprint menu.</p><div class="project-planning-groups">${sprints.filter(sprint=>sprint.status!=="completed").map(sprint=>planningGroup(sprint.title,tasks.filter(task=>task.sprintId===sprint.id),sprint)).join("")}${planningGroup("Backlog",tasks.filter(task=>!task.sprintId||!sprints.some(sprint=>sprint.id===task.sprintId)),null)}${sprints.filter(sprint=>sprint.status==="completed").map(sprint=>planningGroup(sprint.title,tasks.filter(task=>task.sprintId===sprint.id),sprint)).join("")}</div>`;
  /** Renders a real sprint or backlog as a clearly labeled drop destination. @param {string} title Planning name. @param {Array<object>} items Matching filtered work. @param {object|null} sprint Sprint metadata. @returns {string} Planning section. */
  function planningGroup(title,items,sprint){
    const completed=sprint?.status==="completed";
    return `<section class="project-planning-group" ${completed?'data-sprint-readonly="true"':`data-drop-sprint="${esc(sprint?.id||"")}" data-drop-project="${esc(selected.id)}"`} aria-label="${esc(title)}"><header><div><h3>${esc(title)}</h3><p>${items.length} work items · ${totals(items).total} story points${sprint?` · ${esc(sprint.status)} · ${esc(sprint.start)} to ${esc(sprint.end)}`:""}</p></div>${sprint?`<a class="button secondary" href="${projectRoute(selected.id,"sprint")}" data-action="view-sprint" data-id="${esc(sprint.id)}" data-project="${esc(selected.id)}">Open sprint</a>`:""}</header>${items.length?renderers.issueTable(items,state,{...ui,readOnlySprint:completed}):`<p class="planning-drop-hint">${completed?"No matching completed work.":`Drop work here${sprint?" to add it to this sprint":" to return it to Backlog"}.`}</p>`}</section>`;
  }
}

/**
 * Provides the project's shared, query-preserving work search input.
 * @param {object} ui Current query state.
 * @returns {string} Search field markup.
 */
function workSearch(ui) {
  return `<div class="project-work-search"><label class="search-field">${icon("search")}<input id="work-search" type="search" aria-label="Search work items" placeholder="Search work items" value="${esc(ui.workQuery || "")}"></label></div>`;
}

/**
 * Shows only tasks assigned to an actual stored sprint, never an invented active workflow.
 * @param {object} state Workspace state.
 * @param {object} selected Project record.
 * @param {object} ui Scoped transient UI.
 * @param {object} renderers Work board/table render functions.
 * @returns {string} Sprint board or actionable empty state.
 */
function sprintBoard(state, selected, ui, renderers) {
  const sprints = (state.sprints || []).filter((sprint) => sprint.project === selected.id);
  const sprint = selectedProjectSprint(state, ui);
  if (!sprint) return `<section class="project-workspace-empty"><span>${icon("work")}</span><h2>Plan your first sprint</h2><p>Create a sprint in Backlog and assign work to it. Its board will appear here.</p><a class="button primary" href="${projectRoute(selected.id, "backlog")}">Go to Backlog</a></section>`;
  const tasks = visibleWorkTasks(state, ui);
  return `<div class="project-section-heading"><div><h2>Sprint</h2><p>Work assigned to the selected sprint.</p></div><label class="project-sprint-picker"><span class="sr-only">Select sprint</span><select id="project-sprint-filter">${sprints.map((item) => `<option value="${esc(item.id)}" ${item.id === sprint.id ? "selected" : ""}>${esc(item.title)}</option>`).join("")}</select></label></div>
    <div class="project-sprint-banner"><div><strong>${esc(sprint.title)}</strong><p>${esc(sprint.start)} to ${esc(sprint.end)} · ${tasks.length} visible items · ${totals(tasks).total} pts</p></div><span class="project-sprint-state">${esc(sprint.status || "planned")}</span>${sprint.status === "active" ? `<button class="button secondary" data-action="complete-sprint" data-id="${esc(sprint.id)}" data-project="${esc(selected.id)}">Complete sprint</button>` : sprint.status === "completed" ? "" : `<button class="button primary" data-action="start-sprint" data-id="${esc(sprint.id)}" data-project="${esc(selected.id)}">Start sprint</button>`}</div>
    ${workSearch(ui)}${renderers.bulkBar(tasks, ui, state)}${renderers.board(tasks, state, { ...ui, readOnlySprint: sprint.status === "completed" })}${renderSprintChart(state,sprint)}`;
}

/**
 * Filters stored development links to actual navigable web destinations.
 * @param {object} state Workspace state.
 * @param {object} selected Project record.
 * @returns {string} Saved links and working creation/removal controls.
 */
function development(state, selected) {
  const links = (state.developmentLinks || []).filter((link) => link.project === selected.id).map((link) => {
    try { const url = new URL(link.url); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? { ...link, url: url.href, host: url.hostname } : null; } catch { return null; }
  }).filter(Boolean);
  return `<div class="gh-root" data-gh-project="${esc(selected.id)}" data-gh-owner="${canManageLocalProject(selected)?"1":"0"}"><div data-gh-links>${`<div class="project-section-heading"><div><h2>Development</h2><p>Keep repositories, previews and technical links with your project.</p></div><button class="button primary" data-action="add-development-link" data-id="${esc(selected.id)}">${icon("plus")} Add link</button></div>${links.length ? `<div class="project-development-links">${links.map((link) => `<article>${icon("link")}<div><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.title || link.host)}</a><p>${esc(link.host)}</p></div><button class="button secondary" data-action="delete-development-link" data-id="${esc(link.id)}" data-project="${esc(selected.id)}" aria-label="Remove ${esc(link.title || link.host)}">Remove</button></article>`).join("")}</div>` : '<section class="project-workspace-empty"><span>' + icon("link") + '</span><h3>No development links yet</h3><p>Add a repository, deployment or preview URL. Links are saved locally; no repository or deployment service is connected.</p></section>'}`}</div></div>`;
}

/**
 * Reports current project estimates and saved sprint scope without inventing historical chart data.
 * @param {object} state Workspace state.
 * @param {object} selected Project record.
 * @returns {string} Project reports.
 */
function reports(state, selected) {
  const tasks = state.tasks.filter((task) => task.project === selected.id);
  const points = totals(tasks);
  return `<div class="project-section-heading"><div><h2>Reports</h2><p>Current estimates across this project's work.</p></div><span class="pill">Story points</span></div><div class="project-report-metrics">${[["Completed", points.done], ["Remaining", points.remaining], ["Total scope", points.total]].map(([title, value]) => `<section class="project-workspace-panel"><h3>${title}</h3><strong>${value}</strong><span>story points</span></section>`).join("")}</div>${renderSprintReports(state,selected.id)}<section class="project-workspace-panel"><header><h2>Effort by status</h2></header>${statuses.map((status, index) => `<div class="project-status-row"><span class="jira-status jira-status-${index}">${status}</span><strong>${totals(tasks.filter((task) => task.status === status)).total} pts</strong></div>`).join("")}<p class="project-report-note">These are current saved estimates. Sprint charts above use dated saved effort; earlier unrecorded history is not reconstructed.</p></section>`;
}

/**
 * Renders the six peer sections of a project workspace while keeping document routes backward-compatible.
 * @param {object} state Browser workspace.
 * @param {string} projectId Project identity.
 * @param {object} ui Transient projectView, selection, query and sprint choice.
 * @param {object} renderers Shared issue board/table/selection renderers supplied by work.js.
 * @returns {string} Complete project workspace.
 */
export function renderProjectWorkspace(state, projectId, ui = {}, renderers) {
  const selected = state.projects.find((item) => item.id === projectId);
  if (!selected) return '<div class="empty-state"><h1>Project not found</h1><a href="#projects">Back to projects</a></div>';
  const view = views.some(([key]) => key === ui.projectView) ? ui.projectView : "summary";
  const scoped = { ...ui, projectFilter: projectId, projectView: view };
  const content = view === "summary" ? summary(state, selected) : view === "backlog" ? projectBacklog(state, selected, scoped, renderers) : view === "sprint" ? sprintBoard(state, selected, scoped, renderers) : view === "calendar" ? renderProjectCalendar(state,projectId,ui) : view === "vault" ? renderWebVault(state,projectId) : view === "development" ? development(state, selected) : view === "reports" ? reports(state, selected) : documents(state, selected);
  return `<section class="project-workspace" data-project-view="${view}"><p id="task-drag-help" class="sr-only">Drag work items to reorder or change status. Use Alt and arrow keys while focused, or use the row status dropdown.</p><header class="project-workspace-header">${breadcrumbs([{label:"Projects",href:"#projects"},{label:selected.name,href:view==="summary"?null:projectRoute(selected.id,"summary")},...(view==="summary"?[]:[{label:views.find(([key])=>key===view)[1]}])],"jira-breadcrumb")}<div class="project-title-row">${projectIcon(selected)}<h1>${esc(selected.name)}</h1>${star(state, "project", selected.id, selected.name)}<button class="button secondary project-team-button" data-action="project-team" data-id="${esc(selected.id)}">${icon("chats")} Team <span>${selected.members?.length || 0}</span></button><button class="button secondary project-settings-button" data-action="project-settings" data-id="${esc(selected.id)}" aria-label="Project settings"><span aria-hidden="true">⚙</span><span class="project-settings-label"> Settings</span></button></div></header>
    <nav class="project-workspace-tabs" aria-label="Project sections">${views.map(([key, title]) => `<a href="${projectRoute(selected.id, key)}" ${view === key ? 'class="selected" aria-current="page"' : ""}>${title}</a>`).join("")}</nav><div class="project-workspace-content">${content}</div></section>`;
}




