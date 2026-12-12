import {epicChip, nestTasks, taskTotals} from "./work-classification.js";
import {breadcrumbs} from "./breadcrumbs.js";
import { esc, statuses, totals, initials } from "../store.js";
import { icon } from "../icons.js";
import { visibleWorkTasks } from "./work-selection.js";
import { renderProjectWorkspace } from "./project-workspace.js";
import { renderInsights } from "./insights.js";
import {sortWorkTasks,sortHeading} from "./work-sorting.js";
import {taskAssigneeControl} from "./task-assignees.js";
import {taskPointsControl} from "./task-points.js";
import {bulkActions} from "./work-bulk-actions.js";
import {isClosedSprintTask} from "./project-management.js";
export { visibleWorkTasks, changeTaskStatuses } from "./work-selection.js";

const TYPE_GLYPHS = {
  bug: ["bug", '<path d="M9 7.5h6V14a3 3 0 0 1-6 0Z"/><path d="M10 5l1 2.5M14 5l-1 2.5M5 10.5h4M15 10.5h4M5 16.5h4M15 16.5h4M12 11v6"/>'],
  task: ["task", '<rect x="7" y="7" width="10" height="10" rx="2"/>'],
  story: ["story", '<path d="M8 5.5h8v13l-4-3-4 3Z"/>'],
  epic: ["epic", '<path d="M13 4.5 7 13h4l-1 6.5L17 11h-4Z"/>'],
};

/** Renders the classification icon so Bug, Task, Story and custom types are distinguishable by shape as well as colour. @param {string} [type] Work item type. @returns {string} Icon markup. */
function typeIcon(type = "Task") {
  const key = /^(bug|quality|defect)$/i.test(type) ? "bug" : /^story$/i.test(type) ? "story" : /^task$/i.test(type) ? "task" : /^epic$/i.test(type) ? "epic" : "";
  const [cls, path] = TYPE_GLYPHS[key] || ["custom", '<path d="M12 6.5 17.5 12 12 17.5 6.5 12Z"/>'];
  return `<span class="type-icon type-icon-${cls}" title="${esc(type || "Task")}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
}

/**
 * Displays workflow progress and retains a visible bug/quality marker without relying on color alone.
 * @param {object} task Work item.
 * @returns {string} Type marker with an accessible label.
 */
function issueType(task) {
  const status = statuses.includes(task.status) ? task.status : "Not started";
  const paths = {
    "Not started": '<circle cx="12" cy="12" r="8"/>',
    "In progress": '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    "In review": '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2"/>',
    "Done": '<circle cx="12" cy="12" r="8"/><path d="m8 12 3 3 5-6"/>',
  };
  const label = `${task.type || "Task"} · ${status}`;
  return `<span class="work-glyphs">${typeIcon(task.type)}<span class="task-progress-icon task-progress-${statuses.indexOf(status)}" title="${esc(label)}" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[status]}</svg></span></span>`;
}

/**
 * Provides the same stable display key in board, backlog and list views.
 * @param {object} task Work item.
 * @param {object} state Workspace records.
 * @returns {string} Human-readable key.
 */
function issueKey(task, state) {
  return task.key || `BLT-${state.tasks.findIndex((item) => item.id === task.id) + 1}`;
}

/**
 * Renders an assignee badge compatible with the shared profile-photo replacement.
 * @param {string} name Assignee display name.
 * @returns {string} Avatar markup.
 */
function assignee(name) {
  const label = name || "Unassigned";
  return `<span class="avatar tiny ${label === "You" ? "mine" : "blue"}" title="${esc(label)}" aria-label="Assigned to ${esc(label)}">${esc(initials(label))}</span>`;
}

/** Shows a story's task progress and an Add task button. @param {object} task Work item. @param {object} state Workspace. @param {boolean} readonly Whether the item is locked. @returns {string} Controls, empty for tasks. */
function subtaskControls(task, state, readonly) {
  if (task.parent || task.type === "Task") return "";
  const {count, done} = taskTotals(state, task);
  return `${count ? `<span class="subtask-count" title="${done} of ${count} tasks done">${done}/${count} tasks</span>` : ""}${readonly ? "" : `<button type="button" class="add-subtask" data-action="new-subtask" data-id="${esc(task.id)}" aria-label="Add task under ${esc(task.key || task.title)}">+ Task</button>`}`;
}

/** Names the story a task belongs to on board cards. @param {object} task Work item. @param {object} state Workspace. @returns {string} Chip or empty string. */
function parentChip(task, state) {
  const parent = task.parent && state.tasks.find((item) => item.id === task.parent);
  return parent ? `<span class="parent-chip" title="Task under ${esc(parent.title)}">↳ ${esc(parent.key || parent.title)}</span>` : "";
}

/**
 * Creates a compact issue card whose entire surface opens its edit form.
 * @param {object} task Work item.
 * @param {object} state Workspace records.
 * @param {object} ui Current task selection.
 * @returns {string} Issue button markup.
 */
function issueCard(task, state, ui = {}) {
  const project = state.projects.find((item) => item.id === task.project);
  const selected = (ui.selectedTasks || []).includes(task.id);
  return `<div class="jira-card-wrapper"><label class="jira-card-selection"><input type="checkbox" data-task-select="${esc(task.id)}" ${selected ? "checked" : ""} aria-label="Select ${esc(task.key || task.title)}"></label><button class="issue-card jira-issue-card" draggable="true" data-task-id="${esc(task.id)}" aria-describedby="task-drag-help" data-action="edit-task" data-id="${esc(task.id)}">
    <span class="jira-card-project">${esc(project?.name || "Project")}</span>
    <h3>${esc(task.title)}</h3>
    <span class="tag jira-category">${esc(task.type)}</span>${epicChip(state, task)}${parentChip(task,state)}
    <span class="issue-bottom">${issueType(task)}<span class="issue-key">${issueKey(task, state)}</span>
      <span class="jira-points" title="Story points">${task.points} <span class="sr-only">story points</span></span>${assignee(task.assignee)}
    </span>
  </button></div>`;
}

/**
 * Renders the workflow's independently scrollable columns.
 * @param {Array<object>} tasks Filtered work items.
 * @param {object} state Workspace records.
 * @param {object} ui Current task selection.
 * @returns {string} Kanban board markup.
 */
function board(tasks, state, ui = {}) {
  return `<div class="board jira-board" aria-label="Work board">${statuses.map((status, index) => {
    const matching = tasks.filter((task) => task.status === status);
    return `<section class="board-column jira-lane" data-drop-status="${esc(status)}" aria-labelledby="lane-${index}">
      <header class="board-heading"><h2 id="lane-${index}">${esc(status)}</h2><span class="jira-lane-count">${matching.length}</span></header>
      <div class="jira-lane-cards">${matching.map((task) => issueCard(task, state, ui)).join("") || '<p class="jira-lane-empty">No work items</p>'}</div>
      ${ui.readOnlySprint ? "" : `<button class="add-card" data-action="new-task" data-status="${index}">${icon("plus")} Create work item</button>`}
    </section>`;
  }).join("")}</div>`;
}

/**
 * Renders issue information as an accessible table with real edit controls.
 * @param {Array<object>} tasks Filtered work items.
 * @param {object} state Workspace records.
 * @param {object} ui Current selection and project view.
 * @returns {string} Work-item table markup.
 */
function issueTable(tasks, state, ui = {}) {
  tasks=sortWorkTasks(tasks,state,ui.taskSort);
  const selected = new Set(ui.selectedTasks || []);
  const sprintColumn = ui.projectView === "backlog";
  return `<div class="jira-table-wrap"><table class="jira-issue-table" data-task-list="true"><thead><tr><th scope="col"><span class="sr-only">Selection</span></th>${["type","key","summary","status","assignee","points"].map(column=>sortHeading(column,ui.taskSort)).join("")}</tr></thead><tbody>${nestTasks(tasks).map(({task,child}) => {const readonly=ui.readOnlySprint||isClosedSprintTask(state,task);return `<tr class="${child?"is-subtask":""}" draggable="${!readonly}" data-task-id="${esc(task.id)}" aria-describedby="task-drag-help">
    <td data-cell="select"><label class="jira-row-selection"><input type="checkbox" data-task-select="${esc(task.id)}" ${selected.has(task.id) ? "checked" : ""} ${readonly?"disabled":""} aria-label="Select ${esc(task.key || task.title)}"></label></td>
    <td data-cell="type">${issueType(task)}</td><td data-cell="key" class="jira-key-cell">${sprintColumn&&!readonly?'<span class="task-row-grip" draggable="true" aria-hidden="true" title="Drag to a sprint or Backlog">⠿</span>':""}${issueKey(task, state)}</td>
    <td data-cell="summary" class="jira-summary-cell"><button class="jira-summary-link" data-action="edit-task" data-id="${esc(task.id)}">${esc(task.title)}</button>${epicChip(state, task)}${subtaskControls(task,state,readonly)}</td>
    <td data-cell="status" data-label="Status"><select class="jira-inline-status jira-status-${statuses.indexOf(task.status)}" data-task-status="${esc(task.id)}" ${readonly?"disabled":""} aria-label="Status for ${esc(task.key || task.title)}">${statuses.map((status) => `<option value="${status}" ${task.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></td>
    <td data-cell="assignee" data-label="Assignee"><span class="jira-assignee-cell">${taskAssigneeControl(task,state)}</span></td><td data-cell="points" class="jira-point-cell">${taskPointsControl(task,state,readonly)}</td>
  </tr>`;}).join("") || `<tr><td colspan="8" class="jira-empty-cell">No matching work items. Try another project or search.</td></tr>`}</tbody></table></div>`;
}

/**
 * Renders one select-visible control and a scoped batch action bar for the current view.
 * @param {Array<object>} tasks Visible task records.
 * @param {object} ui Transient selected identities.
 * @param {object} state Workspace records for eligible members and sprints.
 * @returns {string} Accessible selection and bulk-status controls.
 */
function bulkBar(tasks, ui = {}, state = {}) {
  tasks=tasks.filter(task=>!isClosedSprintTask(state,task));
  const selected = new Set(ui.selectedTasks || []);
  const count = tasks.filter((task) => selected.has(task.id)).length;
  return `<div class="work-selection-toolbar"><label><input type="checkbox" data-select-visible="true" data-indeterminate="${count > 0 && count < tasks.length}" aria-checked="${count > 0 && count < tasks.length ? "mixed" : count > 0}" ${tasks.length && count === tasks.length ? "checked" : ""} ${tasks.length ? "" : "disabled"}> Select all visible</label><span>${count ? `${count} selected` : `${tasks.length} work items`}</span>${count ? bulkActions(tasks.filter(task=>selected.has(task.id)),state,ui) : ""}</div>`;
}

/**
 * Groups all backlog-view items into planned, active and completed work.
 * @param {Array<object>} tasks Filtered work items.
 * @param {object} state Workspace records.
 * @param {object} ui Current task selection.
 * @returns {string} Backlog sections with current story-point totals.
 */
function backlog(tasks, state, ui = {}) {
  const planned = tasks.filter((task) => task.status === "Not started");
  const active = tasks.filter((task) => task.status === "In progress" || task.status === "In review");
  const completed = tasks.filter((task) => task.status === "Done");
  /** Builds a backlog group. @param {string} title Group name. @param {Array<object>} items Group work. @returns {string} Group markup. */
  const section = (title, items) => `<section class="jira-backlog-section" data-drop-active="${title === "In progress & review"}" data-drop-status="${title === "Backlog" ? "Not started" : title === "Completed" ? "Done" : "In progress"}"><header><div><h2>${title}</h2><span>${items.length} work items · ${totals(items).total} story points</span></div>${title === "Backlog" ? '<button class="button secondary" data-action="new-task" data-status="0">Create work item</button>' : ""}</header>${issueTable(items, state, ui)}</section>`;
  return `<div class="jira-backlog">${section("In progress & review", active)}${section("Backlog", planned)}${section("Completed", completed)}<p class="jira-view-note">Open a project's Backlog to create and plan its sprints.</p></div>`;
}

/**
 * Renders Jira-style board, backlog and list views with persistent edit hooks.
 * @param {object} state Workspace records.
 * @param {object} ui Current view and filter state.
 * @returns {string} Work view markup.
 */
export function work(state, ui) {
  const tasks = visibleWorkTasks(state, { ...ui, projectView: undefined });
  const selected = state.projects.find((item) => item.id === ui.projectFilter);
  const view = ["board", "backlog", "list"].includes(ui.workView) ? ui.workView : "board";
  return `<p id="task-drag-help" class="sr-only">Drag work items to reorder or change status. Use Alt and arrow keys while focused, or open the item to change status.</p><section class="page-heading jira-heading">${breadcrumbs([{label:"Projects",href:"#projects"},...(selected?[{label:selected.name,href:`#project/${encodeURIComponent(selected.id)}/summary`}]:[]),{label:"All Works"}],"jira-breadcrumb")}
    <div class="heading-row"><div><h1>${esc(selected?.name || "All Works")}</h1><p class="jira-project-subtitle">${selected ? esc(selected.description) : "Work items across your workspace"}</p></div><button class="button primary" data-action="new-task">${icon("plus")} Create work item</button></div>
  </section>
  <nav class="jira-view-tabs" aria-label="Work views">${[["board", "Board"], ["backlog", "Backlog"], ["list", "List"]].map(([key, title]) => `<button data-action="work-view" data-id="${key}" aria-pressed="${view === key}" class="${view === key ? "selected" : ""}">${title}</button>`).join("")}</nav>
  <div class="work-toolbar jira-toolbar"><label class="search-field">${icon("search")}<input id="work-search" type="search" aria-label="Search work items" placeholder="Search work items" value="${esc(ui.workQuery || "")}"></label>
    <label class="sr-only" for="project-filter">Filter by project</label><select id="project-filter"><option value="">All projects</option>${state.projects.map((item) => `<option value="${esc(item.id)}" ${ui.projectFilter === item.id ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select>
    <span class="jira-filter-summary">${tasks.length} work items <span>·</span> ${totals(tasks).total} pts</span>
  </div>${bulkBar(tasks, ui, state)}${view === "board" ? board(tasks, state, ui) : view === "backlog" ? backlog(tasks, state, ui) : issueTable(tasks, state, ui)}`;
}

/**
 * Reports actual current point totals without inventing historical sprint data.
 * @param {object} state Workspace records.
 * @param {object} options Current project and metric filters.
 * @returns {string} Reports view markup.
 */
export function insights(state, options = {}) { return renderInsights(state, options); }

/**
 * Renders project documents as a file list, retaining author-owned note names.
 * @param {object} state Workspace records.
 * @param {string} projectId Selected project identity.
 * @param {object} ui Current project view and task selection.
 * @returns {string} Project notes directory markup.
 */
export function project(state, projectId, ui = {}) {
  return renderProjectWorkspace(state, projectId, ui, { board, issueTable, bulkBar });
}

