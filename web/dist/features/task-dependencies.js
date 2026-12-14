// "Blocks" and "blocked by" links between work items in one project.
// Only `blockedBy` is stored (on the blocked item), so the two directions can never disagree.

const ids = (task) => (Array.isArray(task?.blockedBy) ? task.blockedBy : []);
const label = (task) => task.key || task.title;

/** Items this one is waiting on, ignoring links to anything deleted or moved to another project. */
export function blockers(state, task) {
  const wanted = new Set(ids(task));
  return state.tasks.filter((other) => wanted.has(other.id) && other.project === task.project && other.id !== task.id);
}

/** Items waiting on this one. */
export function blocking(state, task) {
  return state.tasks.filter((other) => other.project === task.project && other.id !== task.id && ids(other).includes(task.id));
}

/** An item is blocked while anything it waits on is not done. */
export function openBlockers(state, task) {
  return blockers(state, task).filter((other) => other.status !== "Done");
}

/** True when `targetId` is `task` itself or anything it already waits on, directly or indirectly. */
function waitsOn(state, task, targetId) {
  const byId = new Map(state.tasks.map((item) => [item.id, item]));
  const seen = new Set(), queue = [task.id];
  while (queue.length) {
    const current = queue.pop();
    if (current === targetId) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    queue.push(...ids(byId.get(current)));
  }
  return false;
}

function link(state, blocked, blocker) {
  if (blocked.id === blocker.id) throw Error("A work item cannot block itself.");
  if (blocked.project !== blocker.project) throw Error("Only items in the same project can be linked.");
  if (waitsOn(state, blocker, blocked.id)) throw Error(`${label(blocker)} already waits on ${label(blocked)}, so this link would form a loop.`);
  if (!ids(blocked).includes(blocker.id)) blocked.blockedBy = [...ids(blocked), blocker.id];
}

function unlink(blocked, blockerId) {
  const rest = ids(blocked).filter((id) => id !== blockerId);
  if (rest.length) blocked.blockedBy = rest;
  else delete blocked.blockedBy;
}

/**
 * Replaces both sides of one item's links. Throws before the caller saves if a link is invalid.
 * @param {object} draft Workspace draft. @param {string} taskId Item being edited.
 * @param {{blockedBy?: string[], blocks?: string[]}} links Wanted links; an omitted side is left alone.
 */
export function setLinks(draft, taskId, { blockedBy, blocks }) {
  const task = draft.tasks.find((item) => item.id === taskId);
  if (!task) throw Error("This work item no longer exists.");
  const find = (id) => {
    const found = draft.tasks.find((item) => item.id === id);
    if (!found) throw Error("A linked work item no longer exists.");
    return found;
  };
  // remove first, so swapping a link's direction in one save is not mistaken for a loop
  if (blockedBy) for (const other of blockers(draft, task)) if (!blockedBy.includes(other.id)) unlink(task, other.id);
  if (blocks) for (const other of blocking(draft, task)) if (!blocks.includes(other.id)) unlink(other, task.id);
  for (const id of blockedBy || []) link(draft, task, find(id));
  for (const id of blocks || []) link(draft, find(id), task);
}

/** Drops every link to or from an item, for deletion or a move to another project. */
export function removeLinks(draft, taskId) {
  for (const item of draft.tasks) if (ids(item).includes(taskId)) unlink(item, taskId);
  const task = draft.tasks.find((item) => item.id === taskId);
  if (task) delete task.blockedBy;
}

/** The warning shown when an item is completed while still blocked, or "" when there is nothing to say. */
export function blockedWarning(state, taskIds) {
  const blocked = state.tasks.filter((task) => taskIds.includes(task.id) && task.status === "Done" && openBlockers(state, task).length);
  if (!blocked.length) return "";
  if (blocked.length > 1) return `${blocked.length} completed items are still blocked by unfinished work.`;
  return `${label(blocked[0])} is done but still blocked by ${openBlockers(state, blocked[0]).map(label).join(", ")}.`;
}
