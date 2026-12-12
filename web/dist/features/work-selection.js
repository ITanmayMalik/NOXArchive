import { statuses } from "../store.js";

/**
 * Resolves a selected sprint only inside its owning project, preferring an active sprint on first open.
 * @param {object} state Browser workspace.
 * @param {object} ui Project scope and optional selected sprint identity.
 * @returns {object|null} Selected project sprint or null when none exists.
 */
export function selectedProjectSprint(state, ui) {
  const sprints = (state.sprints || []).filter((sprint) => sprint.project === ui.projectFilter);
  return sprints.find((sprint) => sprint.id === ui.sprintId) || sprints.find((sprint) => sprint.status === "active") || sprints.find((sprint) => sprint.status !== "completed") || sprints[0] || null;
}

/**
 * Returns exactly the tasks available to the current project, search and sprint view.
 * @param {object} state Browser workspace.
 * @param {object} ui Project filter, search text and current work/project view.
 * @returns {Array<object>} Visible tasks, preserving stored ordering.
 */
export function visibleWorkTasks(state, ui = {}) {
  const query = String(ui.workQuery || "").trim().toLowerCase();
  const sprint = ui.projectView === "sprint" ? selectedProjectSprint(state, ui) : null;
  return state.tasks.filter((task) => {
    if (ui.projectFilter && task.project !== ui.projectFilter) return false;
    if (query && !`${task.title} ${task.key || ""}`.toLowerCase().includes(query)) return false;
    if (ui.projectView === "sprint") return sprint !== null && task.sprintId === sprint.id;
    return true;
  });
}

/**
 * Changes only valid selected records inside the allowed project, retaining every unrelated field and record.
 * Repeating a completed update is a no-op. The caller intersects selection with visibleWorkTasks before invoking it.
 * @param {object} state Mutable browser workspace.
 * @param {Array<string>} ids Selected task identities.
 * @param {string} status New valid workflow status.
 * @param {string} allowedProject Optional strict project boundary.
 * @returns {boolean} Whether at least one status changed.
 */
export function changeTaskStatuses(state, ids, status, allowedProject) {
  if (!Array.isArray(ids) || !statuses.includes(status)) return false;
  const selected = new Set(ids.filter((id) => typeof id === "string"));
  const eligible = (task) => selected.has(task.id) && (allowedProject === undefined || task.project === allowedProject) && task.status !== status;
  if (!state.tasks.some(eligible)) return false;
  state.tasks = state.tasks.map((task) => eligible(task) ? { ...task, status } : task);
  return true;
}
