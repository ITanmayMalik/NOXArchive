import { esc } from "../store.js";
import { PROJECT_COLORS } from "./project-create-data.js";

/** Types every project starts with; projects may add their own on top. */
export const DEFAULT_WORK_TYPES = Object.freeze(["Story", "Bug"]);
/** Tasks are never created alone: they always sit under a story. */
export const SUBTASK_TYPE = "Task";
export const MAX_CUSTOM_TYPES = 12;
export const MAX_EPICS = 50;

/** Normalises a user-entered label. @param {unknown} value Raw text. @returns {string} Trimmed single-spaced text. */
const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Finds a project record. @param {object} state Workspace. @param {string} projectId Project ID. @returns {object} Project. */
function projectOf(state, projectId) {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) throw Error("This project no longer exists.");
  return project;
}

/** Lists the classifications usable in a project, keeping a work item's legacy type selectable. @param {object} project Project record. @param {string} [current] Type already on the work item. @returns {string[]} Type names. */
export function projectWorkTypes(project, current = "") {
  const all = [...DEFAULT_WORK_TYPES, ...(project?.workTypes || [])];
  if (current && !all.some((name) => same(name, current))) all.push(current);
  return all;
}

/** Adds a project-specific work item type. @param {object} state Workspace. @param {string} projectId Project ID. @param {string} name New type. @returns {string} Stored name. */
export function addWorkType(state, projectId, name) {
  const project = projectOf(state, projectId), label = clean(name);
  if (!label || label.length > 24) throw Error("Enter a type name of 1 to 24 characters.");
  if (projectWorkTypes(project).some((item) => same(item, label))) throw Error(`“${label}” already exists in this project.`);
  if ((project.workTypes || []).length >= MAX_CUSTOM_TYPES) throw Error(`A project can have up to ${MAX_CUSTOM_TYPES} custom types.`);
  project.workTypes = [...(project.workTypes || []), label];
  return label;
}

/** Removes a custom type; its work items fall back to Task so nothing is lost. @param {object} state Workspace. @param {string} projectId Project ID. @param {string} name Type to remove. @returns {number} Work items moved to Task. */
export function removeWorkType(state, projectId, name) {
  const project = projectOf(state, projectId);
  if (DEFAULT_WORK_TYPES.some((item) => same(item, name))) throw Error("Story and Bug are built in and cannot be removed.");
  project.workTypes = (project.workTypes || []).filter((item) => !same(item, name));
  let moved = 0;
  for (const task of state.tasks) if (task.project === projectId && same(task.type || "", name)) { task.type = "Story"; moved += 1; }
  return moved;
}

/** Creates an epic: a named group of related work, not a work item itself. @param {object} state Workspace. @param {string} projectId Project ID. @param {{name:string,color?:string}} fields Epic fields. @param {function():string} makeId ID factory. @returns {object} Epic. */
export function createEpic(state, projectId, { name, color }, makeId) {
  const project = projectOf(state, projectId), label = clean(name), epics = project.epics || [];
  if (!label || label.length > 60) throw Error("Enter an epic name of 1 to 60 characters.");
  if (epics.some((epic) => same(epic.name, label))) throw Error(`An epic named “${label}” already exists.`);
  if (epics.length >= MAX_EPICS) throw Error(`A project can have up to ${MAX_EPICS} epics.`);
  const epic = { id: makeId(), name: label, color: PROJECT_COLORS.includes(color) ? color : PROJECT_COLORS[epics.length % PROJECT_COLORS.length] };
  project.epics = [...epics, epic];
  return epic;
}

/** Renames or recolours an epic. @param {object} state Workspace. @param {string} projectId Project ID. @param {string} epicId Epic ID. @param {{name?:string,color?:string}} fields Changes. */
export function updateEpic(state, projectId, epicId, { name, color }) {
  const project = projectOf(state, projectId), epic = (project.epics || []).find((item) => item.id === epicId);
  if (!epic) throw Error("This epic no longer exists.");
  if (name !== undefined) {
    const label = clean(name);
    if (!label || label.length > 60) throw Error("Enter an epic name of 1 to 60 characters.");
    if (project.epics.some((item) => item.id !== epicId && same(item.name, label))) throw Error(`An epic named “${label}” already exists.`);
    epic.name = label;
  }
  if (color && PROJECT_COLORS.includes(color)) epic.color = color;
}

/** Deletes an epic and unlinks its work items; the work items themselves stay. @param {object} state Workspace. @param {string} projectId Project ID. @param {string} epicId Epic ID. @returns {number} Work items unlinked. */
export function deleteEpic(state, projectId, epicId) {
  const project = projectOf(state, projectId);
  project.epics = (project.epics || []).filter((item) => item.id !== epicId);
  let unlinked = 0;
  for (const task of state.tasks) if (task.project === projectId && task.epic === epicId) { delete task.epic; unlinked += 1; }
  return unlinked;
}

/** Returns the epic a work item belongs to, if it still exists. @param {object} state Workspace. @param {object} task Work item. @returns {object|undefined} Epic. */
export function epicOf(state, task) {
  if (!task?.epic) return undefined;
  return state.projects.find((project) => project.id === task.project)?.epics?.find((epic) => epic.id === task.epic);
}

/** Summarises progress for one epic. @param {object} state Workspace. @param {object} epic Epic. @param {string} projectId Project ID. @returns {{count:number,done:number,points:number,donePoints:number}} Progress. */
export function epicProgress(state, epic, projectId) {
  const items = state.tasks.filter((task) => task.project === projectId && task.epic === epic.id);
  const done = items.filter((task) => task.status === "Done");
  const sum = (list) => list.reduce((total, task) => total + (Number(task.points) || 0), 0);
  return { count: items.length, done: done.length, points: sum(items), donePoints: sum(done) };
}

/** Builds the Type and Epic selects for the work item form. @param {object} state Workspace. @param {string} projectId Project ID. @param {object|null} task Work item being edited. @returns {string} Form markup. */
export function classificationFields(state, projectId, task = null) {
  const project = state.projects.find((item) => item.id === projectId);
  const current = task?.type || "Story";
  const types = projectWorkTypes(project, task?.type || "").map((name) => `<option ${same(name, current) ? "selected" : ""}>${esc(name)}</option>`).join("");
  const epics = (project?.epics || []).map((epic) => `<option value="${esc(epic.id)}" ${task?.epic === epic.id ? "selected" : ""}>${esc(epic.name)}</option>`).join("");
  return `<label>Type<select name="type">${types}</select></label><label>Epic<select name="epic"><option value="">No epic</option>${epics}</select></label>`;
}

/** Finds the story a task may sit under: same project, itself top-level and not the task itself. @param {object} state Workspace. @param {string} projectId Project ID. @param {string} parentId Requested parent. @param {string} [selfId] Task being saved. @returns {object|undefined} Story record. */
export function validParent(state, projectId, parentId, selfId = "") {
  const parent = state.tasks.find((item) => item.id === parentId);
  return parent && parent.project === projectId && !parent.parent && parent.id !== selfId ? parent : undefined;
}

/** Normalises submitted values against the project's real options; a task under a story is always a Task and inherits its epic. @param {object} state Workspace. @param {string} projectId Project ID. @param {string} type Submitted type. @param {string} epic Submitted epic ID. @param {string} [previousType] Existing legacy type. @param {string} [parentId] Story this task sits under. @param {string} [selfId] Task being saved. @returns {{type:string,epic:string,parent:string}} Safe values. */
export function resolveClassification(state, projectId, type, epic, previousType = "", parentId = "", selfId = "") {
  const project = state.projects.find((item) => item.id === projectId);
  const parent = parentId ? validParent(state, projectId, parentId, selfId) : undefined;
  if (parent) return { type: SUBTASK_TYPE, epic: parent.epic || "", parent: parent.id };
  const allowed = projectWorkTypes(project, previousType === SUBTASK_TYPE ? "" : previousType);
  return { type: allowed.find((name) => same(name, String(type || ""))) || "Story", epic: (project?.epics || []).some((item) => item.id === epic) ? epic : "", parent: "" };
}

/** Orders rows so each story's tasks follow it, indented; tasks whose story is not in the list stay in place. @param {object[]} tasks Visible tasks. @returns {{task:object,child:boolean}[]} Ordered rows. */
export function nestTasks(tasks) {
  const ids = new Set(tasks.map((task) => task.id)), kids = new Map();
  for (const task of tasks) if (task.parent && ids.has(task.parent)) kids.set(task.parent, [...(kids.get(task.parent) || []), task]);
  const rows = [];
  for (const task of tasks) {
    if (task.parent && ids.has(task.parent)) continue;
    rows.push({ task, child: false });
    for (const kid of kids.get(task.id) || []) rows.push({ task: kid, child: true });
  }
  return rows;
}

/** Counts a story's tasks. @param {object} state Workspace. @param {object} story Story record. @returns {{count:number,done:number}} Task totals. */
export function taskTotals(state, story) {
  const kids = state.tasks.filter((task) => task.parent === story.id);
  return { count: kids.length, done: kids.filter((task) => task.status === "Done").length };
}

/** Renders a small epic chip for cards and rows. @param {object} state Workspace. @param {object} task Work item. @returns {string} Chip markup or empty string. */
export function epicChip(state, task) {
  const epic = epicOf(state, task);
  return epic ? `<span class="epic-chip epic-c-${esc(epic.color)}" title="Epic: ${esc(epic.name)}"><i aria-hidden="true"></i>${esc(epic.name)}</span>` : "";
}

/** Renders the project summary panel that manages epics and custom types. @param {object} state Workspace. @param {object} project Project. @returns {string} Panel markup. */
export function classificationPanel(state, project) {
  const epics = (project.epics || []).map((epic) => {
    const p = epicProgress(state, epic, project.id), pct = p.points ? Math.round((p.donePoints / p.points) * 100) : p.count ? Math.round((p.done / p.count) * 100) : 0;
    return `<li class="epic-row epic-c-${esc(epic.color)}"><div><strong><i aria-hidden="true"></i>${esc(epic.name)}</strong><span>${p.done}/${p.count} work items · ${p.donePoints}/${p.points} pts</span></div><progress max="100" value="${pct}" aria-label="${esc(epic.name)} ${pct}% complete"></progress><span class="epic-actions"><button type="button" class="text-link" data-epic-edit="${esc(epic.id)}">Edit</button></span></li>`;
  }).join("");
  const types = projectWorkTypes(project).map((name) => `<li class="type-chip">${esc(name)}</li>`).join("");
  return `<section class="project-workspace-panel project-classification"><header><h2>Epics &amp; types</h2><span>Group and classify work</span></header>
  <div class="classification-block"><div class="classification-head"><h3>Epics</h3><button type="button" class="button secondary" data-epic-new>New epic</button></div>${epics ? `<ul class="epic-list">${epics}</ul>` : '<p class="muted">Epics group related work, like a launch or a theme. They are not work items, so nothing needs to be linked to them.</p>'}</div>
  <div class="classification-block"><div class="classification-head"><h3>Work item types</h3><button type="button" class="button secondary" data-types-manage>Manage types</button></div><ul class="type-list">${types}</ul></div></section>`;
}
