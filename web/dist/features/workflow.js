// Per-project workflow statuses.
//
// A work item's stored `status` is always one of the four standard values, so the Android app,
// story point reports, completion and dependency checks keep working unchanged. A project's own
// statuses sit on top: each has a category that decides which standard value it stores, and the
// item remembers which one it is in `stage`.

export const CATEGORIES = { todo: "To do", progress: "In progress", done: "Done" };
export const STATUS_COLORS = ["grey", "blue", "purple", "amber", "green", "red"];
export const STATUS_LIMIT = 12;

export const DEFAULT_STATUSES = Object.freeze([
  { id: "Not started", name: "Not started", category: "todo", color: "grey" },
  { id: "In progress", name: "In progress", category: "progress", color: "blue" },
  { id: "In review", name: "In review", category: "progress", color: "purple" },
  { id: "Done", name: "Done", category: "done", color: "green" },
].map(Object.freeze));

const STANDARD = { todo: "Not started", progress: "In progress", done: "Done" };

/** Whether a project has changed its statuses. Untouched projects store nothing. */
export const isCustomised = (project) => Array.isArray(project?.statuses) && project.statuses.length > 0;

export const projectStatuses = (project) => (isCustomised(project) ? project.statuses : DEFAULT_STATUSES);

/** The standard value stored on items in this status. */
export const baseStatus = (status) => (status.id === "In review" && status.category === "progress" ? "In review" : STANDARD[status.category]);

const categoryOf = (value) => (value === "Done" ? "done" : value === "In progress" || value === "In review" ? "progress" : "todo");

/**
 * The status an item is in. `stage` counts only while it still agrees with the stored value, so a
 * change made on Android (or a removed status) falls back to a status of the right kind.
 */
export function statusOf(project, task) {
  const list = projectStatuses(project);
  return list.find((s) => s.id === task.stage && baseStatus(s) === task.status)
    || list.find((s) => s.id === task.status && baseStatus(s) === task.status)
    || list.find((s) => baseStatus(s) === task.status)
    || list.find((s) => s.category === categoryOf(task.status))
    || list[0];
}

/** Finds a status by id, accepting a standard value from screens that do not know the project. */
export function findStatus(project, id) {
  return projectStatuses(project).find((s) => s.id === id) || statusOf(project, { status: id });
}

/** The matching status in another project: same id if it has it, otherwise one that stores the same value. */
export function carryStatus(from, to, id) {
  return findStatus(to, projectStatuses(to).some((s) => s.id === id) ? id : baseStatus(findStatus(from, id))).id;
}

/** Writes a status onto an item. */
export function applyStatus(project, task, id) {
  const status = findStatus(project, id);
  task.status = baseStatus(status);
  // always written once customised, so sync never brings an older stage back
  if (isCustomised(project)) task.stage = status.id;
  return status;
}

const project = (draft, projectId) => {
  const found = draft.projects.find((item) => item.id === projectId);
  if (!found) throw Error("This project no longer exists.");
  return found;
};
const own = (target) => {
  if (!isCustomised(target)) target.statuses = DEFAULT_STATUSES.map((s) => ({ ...s }));
  return target.statuses;
};
const cleanName = (list, name, id) => {
  const clean = String(name || "").trim().replace(/\s+/g, " ");
  if (!clean || clean.length > 30) throw Error("Status names must contain 1 to 30 characters.");
  // names become CSV cells, so none may start like a spreadsheet formula
  if (/^[=+@\-]/.test(clean)) throw Error("Status names cannot start with =, +, - or @.");
  if (list.some((s) => s.id !== id && s.name.toLowerCase() === clean.toLowerCase())) throw Error("This project already has a status with that name.");
  return clean;
};
const color = (value) => (STATUS_COLORS.includes(value) ? value : "grey");

export function addStatus(draft, projectId, { name, category, color: chosen }) {
  const target = project(draft, projectId), list = projectStatuses(target);
  if (!Object.hasOwn(CATEGORIES, category)) throw Error("Choose a category.");
  if (list.length >= STATUS_LIMIT) throw Error(`A project can have up to ${STATUS_LIMIT} statuses.`);
  const status = { id: crypto.randomUUID(), name: cleanName(list, name), category, color: color(chosen) };
  // place it after the last status of its category, so the board keeps reading left to right
  const statuses = own(target), after = statuses.findLastIndex((s) => s.category === category);
  statuses.splice(after < 0 ? statuses.length : after + 1, 0, status);
  return status;
}

export function updateStatus(draft, projectId, id, changes) {
  const target = project(draft, projectId), name = changes.name === undefined ? undefined : cleanName(projectStatuses(target), changes.name, id);
  const status = own(target).find((s) => s.id === id);
  if (!status) throw Error("This status no longer exists.");
  if (name !== undefined) status.name = name;
  if (changes.color !== undefined) status.color = color(changes.color);
}

/** Moves a status one place left (-1) or right (1). */
export function reorderStatus(draft, projectId, id, step) {
  const statuses = own(project(draft, projectId)), from = statuses.findIndex((s) => s.id === id), to = from + step;
  if (from < 0 || to < 0 || to >= statuses.length) return;
  [statuses[from], statuses[to]] = [statuses[to], statuses[from]];
}

/** Removes a status and moves its items to another. Every category keeps at least one status. */
export function removeStatus(draft, projectId, id, moveTo) {
  const target = project(draft, projectId), list = projectStatuses(target);
  const status = list.find((s) => s.id === id), destination = list.find((s) => s.id === moveTo);
  if (!status) throw Error("This status no longer exists.");
  if (!destination || destination.id === id) throw Error("Choose where its work items should go.");
  if (list.filter((s) => s.category === status.category).length === 1) throw Error(`Keep at least one “${CATEGORIES[status.category]}” status.`);
  const closed = new Set((draft.sprints || []).filter((s) => s.status === "completed").map((s) => s.id));
  // completed sprints keep their history: their items fall back to a status of the same kind
  const moving = draft.tasks.filter((t) => t.project === projectId && !closed.has(t.sprintId) && statusOf(target, t).id === id);
  target.statuses = own(target).filter((s) => s.id !== id);
  for (const task of moving) applyStatus(target, task, destination.id);
  return moving.map((t) => t.id);
}
