import { projectStatuses, statusOf } from "./workflow.js";
import { statuses } from "../store.js";

/**
 * Migrates positional display keys once, preserving identity when cards are reordered or deleted.
 * @param {object} state Loaded workspace.
 * @returns {object} Same workspace with stable keys and a monotonic allocation counter.
 */
export function ensureTaskKeys(state) {
  const used = new Set();
  let next = Math.max(1, Number.isSafeInteger(state.nextTaskNumber) ? state.nextTaskNumber : 1);
  for (const task of state.tasks) {
    const number = /^BLT-([1-9]\d*)$/.exec(task.key || "");
    if (number && !used.has(task.key)) { used.add(task.key); next = Math.max(next, Number(number[1]) + 1); }
    else delete task.key;
  }
  for (const task of state.tasks) if (!task.key) {
    while (used.has(`BLT-${next}`)) next++;
    task.key = `BLT-${next++}`; used.add(task.key);
  }
  state.nextTaskNumber = next;
  return state;
}

/**
 * Reserves a never-reused human-readable work key.
 * @param {object} state Workspace with migrated work keys.
 * @returns {string} New stable key.
 */
export function allocateTaskKey(state) {
  ensureTaskKeys(state);
  return `BLT-${state.nextTaskNumber++}`;
}

/**
 * Moves a task without altering its key, estimate, project, assignee or other work records.
 * @param {object} state Mutable workspace.
 * @param {string} taskId Existing task ID.
 * @param {string} status Valid destination status.
 * @param {string|null} beforeId Optional task before which the item should be inserted.
 * @returns {boolean} Whether the order or status actually changed.
 */
export function moveTask(state, taskId, status, beforeId = null) {
  const task = state.tasks.find(item => item.id === taskId);
  if (!task || !statuses.includes(status) || beforeId === taskId) return false;
  if (beforeId && !state.tasks.some(item => item.id === beforeId)) return false;
  const previous = state.tasks.map(item => `${item.id}:${item.status}`).join("|");
  const remaining = state.tasks.filter(item => item.id !== taskId);
  const destination = beforeId ? remaining.findIndex(item => item.id === beforeId) : (() => {
    const last = remaining.findLastIndex(item => item.status === status);
    return last < 0 ? remaining.length : last + 1;
  })();
  remaining.splice(destination, 0, { ...task, status });
  if (previous === remaining.map(item => `${item.id}:${item.status}`).join("|")) return false;
  state.tasks = remaining;
  return true;
}

/**
 * Computes an accessible keyboard move within the current project and workflow.
 * @param {object} state Workspace records.
 * @param {string} taskId Focused task.
 * @param {string} key Arrow key pressed with Alt.
 * @returns {object|null} Destination arguments or null at the edge of the workflow.
 */
export function keyboardTaskMove(state, taskId, key) {
  const task = state.tasks.find(item => item.id === taskId);
  if (!task) return null;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const project = state.projects?.find(item => item.id === task.project), list = projectStatuses(project);
    const next = list[list.indexOf(statusOf(project, task)) + (key === "ArrowLeft" ? -1 : 1)];
    return next ? { status: next.id, beforeId: null } : null;
  }
  const owner = state.projects?.find(item => item.id === task.project), here = statusOf(owner, task).id;
  const lane = state.tasks.filter(item => item.project === task.project && statusOf(owner, item).id === here);
  const index = lane.findIndex(item => item.id === taskId);
  if (key === "ArrowUp" && index > 0) return { status: here, beforeId: lane[index - 1].id };
  if (key === "ArrowDown" && index < lane.length - 1) return { status: here, beforeId: lane[index + 2]?.id || null };
  return null;
}
