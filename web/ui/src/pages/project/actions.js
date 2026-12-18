// Workspace mutations for the project page. Each runs inside `update()`, so a thrown error leaves the workspace untouched.
import { update, getWorkspace } from "../../core/workspace.js";
import { toast } from "../../core/legacy-host.js";
import { addField, removeField, cleanValues, projectFields } from "../../../../dist/features/custom-fields.js";
import { findStatus, baseStatus, applyStatus, isCustomised, addStatus, updateStatus, reorderStatus, removeStatus } from "../../../../dist/features/workflow.js";
import { setLinks, removeLinks, blockedWarning } from "../../../../dist/features/task-dependencies.js";
import { id as newId, normalizeAssignee } from "../../../../dist/store.js";
import { moveTask, allocateTaskKey } from "../../../../dist/features/task-movement.js";
import { moveTaskToSprint } from "../../../../dist/features/sprint-movement.js";
import { changeTaskStatuses } from "../../../../dist/features/work-selection.js";
import { applyBulkFields } from "../../../../dist/features/work-bulk-actions.js";
import { createSprint, transitionSprint, addDevelopmentLink, isClosedSprintTask, assignSprint } from "../../../../dist/features/project-management.js";
import { resolveClassification, addWorkType, removeWorkType, createEpic, deleteEpic, updateEpic } from "../../../../dist/features/work-classification.js";
import { detailFields, applyRules, recordChanges, addComment, logTime, toggleWatch } from "../../../../dist/features/task-details.js";
import { addMembers, removeMembers, removeAllMembers } from "./members.js";
import { projectSeats, assertSeatCapacity, currentPlan } from "../../../../dist/features/plans.js";
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { projectInviteEmails } from "../../../../dist/features/project-create-data.js";
import { nextRecurringDue, validCalendarDay } from "../calendar/calendarModel.js";

/** The name comments and history are saved under. */
export const me = (workspace) => workspace.profile?.displayName || "You";
export const commentOn = (taskId, text) => run((draft) => addComment(draft, taskId, me(draft), text));
export const addTime = (taskId, text) => run((draft) => logTime(draft, taskId, me(draft), text));
export const watch = (taskId) => run((draft) => toggleWatch(draft, taskId, me(draft)));
export const setRules = (projectId, rules) => run((draft) => { project(draft, projectId).rules = rules.slice(0, 30); });
export const saveTemplate = (projectId, template) => run((draft) => {
  const owner = project(draft, projectId), name = String(template.name || "").trim().slice(0, 60);
  if (!name) throw Error("Name the template.");
  owner.taskTemplates = [...(owner.taskTemplates || []).filter((t) => t.name !== name), { ...template, id: newId(), name }].slice(-20);
});

/** Runs a mutation. @param {(draft:object)=>unknown} fn Mutation. @returns {{ok:boolean,message:string,value:unknown}} Result; failures keep the workspace unchanged. */
export function run(fn) {
  let value;
  try {
    update((draft) => {
      // Every change to work goes through here, so rules and history cannot be missed.
      const before = structuredClone(draft.tasks || []);
      value = fn(draft);
      applyRules(draft, before);
      recordChanges(draft, before, me(draft), (owner, key) => findStatus(owner, key)?.name || key);
    });
    return { ok: true, message: "", value }; }
  catch (error) { return { ok: false, message: error?.message || "That could not be saved. Nothing was changed.", value: undefined }; }
}
/** Completing blocked work is allowed, but said out loud. Deferred so the caller's own "saved" toast does not replace it. */
function warnIfBlocked(ids, result) {
  const message = result.ok && ids.length ? blockedWarning(getWorkspace(), ids) : "";
  if (message) setTimeout(() => toast(message), 0);
  return result;
}
const project = (draft, projectId) => { const found = draft.projects.find((p) => p.id === projectId); if (!found) throw Error("This project no longer exists."); return found; };

/** Spawns the next recurring task occurrence once when a recurring item moves into Done. */
function spawnNextRecurrence(draft, task, prevStatus) {
  if (!task || !task.repeat || task.repeatSpawned) return;
  if (task.status !== "Done" || prevStatus === "Done") return;
  if (!validCalendarDay(task.due)) return;
  const nextDue = nextRecurringDue(task.due, task.repeat);
  if (!nextDue) return;
  task.repeatSpawned = true;
  draft.tasks.push({
    id: newId(),
    key: allocateTaskKey(draft),
    project: task.project,
    title: task.title,
    description: task.description || "",
    type: task.type || "Task",
    status: "Not started",
    points: task.points || 0,
    due: nextDue,
    repeat: task.repeat,
    repeatSpawned: false,
    assignee: task.assignee || "Unassigned",
    ...(task.priority ? { priority: task.priority } : {}),
    ...(task.labels?.length ? { labels: [...task.labels] } : {}),
    ...(task.epic ? { epic: task.epic } : {}),
  });
}

/** Creates or updates a work item in one project. @param {object} values Form values plus optional `id` and `sprintId`. */
export const saveTask = (projectId, values) => warnIfBlocked(values.id ? [values.id] : [], run((draft) => {
  const existing = values.id ? draft.tasks.find((t) => t.id === values.id) : undefined;
  const prevStatus = existing?.status || "";
  if (existing && isClosedSprintTask(draft, existing)) throw Error("Completed sprint work is read-only.");
  const title = String(values.title || "").trim();
  if (!title) throw Error("Enter a work item title.");
  const points = Number(values.points);
  if (!Number.isInteger(points) || points < 0 || points > 999) throw Error("Story points must be a whole number from 0 to 999.");
  if (values.start && values.due && values.start > values.due) throw Error("The start date cannot be after the due date.");
  const owner = draft.projects.find((p) => p.id === projectId), chosen = findStatus(owner, values.status);
  const repeat = ["daily", "weekly", "monthly"].includes(values.repeat) ? values.repeat : "";
  const task = {
    id: existing?.id || newId(), key: existing?.key || allocateTaskKey(draft), title: title.slice(0, 120), description: String(values.description || "").slice(0, 2000),
    project: projectId, status: baseStatus(chosen), ...(isCustomised(owner) ? { stage: chosen.id } : {}), points, due: String(values.due || ""), ...(repeat ? { repeat } : {}), ...(values.start !== undefined ? { start: String(values.start) } : {}), assignee: normalizeAssignee(draft, projectId, values.assignee),
    ...resolveClassification(draft, projectId, values.type, values.epic, existing?.type, String(values.parent || ""), existing?.id || ""),
    ...detailFields(values),
  };
  if (!task.epic) delete task.epic;
  if (!task.parent) delete task.parent;
  if (existing && existing.project !== projectId) removeLinks(draft, existing.id);
  if (existing) { const merged = { ...existing, ...task }; if (!task.epic) delete merged.epic; if (!task.parent) delete merged.parent; if (!repeat) { delete merged.repeat; delete merged.repeatSpawned; } draft.tasks[draft.tasks.indexOf(existing)] = merged; }
  else { if (values.sprintId) task.sprintId = values.sprintId; draft.tasks.push(task); }
  const saved = draft.tasks.find((t) => t.id === task.id), story = saved.parent && draft.tasks.find((t) => t.id === saved.parent);
  if (story && !draft.sprints?.some((s) => s.id === saved.sprintId && s.status === "completed")) saved.sprintId = story.sprintId || "";
  if (saved.sprintId && !draft.sprints?.some((s) => s.id === saved.sprintId && s.project === saved.project && s.status !== "completed")) saved.sprintId = "";
  // values belong to the project's own fields, so a move to another project drops the old ones
  if (values.fields || saved.fields) saved.fields = cleanValues(projectFields(draft.projects.find((p) => p.id === projectId)), values.fields || saved.fields);
  if (values.blockedBy || values.blocks) setLinks(draft, saved.id, { blockedBy: values.blockedBy, blocks: values.blocks });
  spawnNextRecurrence(draft, saved, prevStatus);
  return saved.id;
}));

/** Sets the timeline dates of one item. @param {string} taskId Work item. @param {{start:string,due:string}} dates New dates. */
export const setDates = (taskId, { start, due }) => run((draft) => {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) throw Error("This work item no longer exists.");
  if (isClosedSprintTask(draft, task)) throw Error("Completed sprint work is read-only.");
  if (start && due && start > due) throw Error("The start date cannot be after the due date.");
  task.start = start; task.due = due;
});

/** Deletes a work item; its tasks become stories. @param {string} taskId Work item. */
export const deleteTask = (taskId) => run((draft) => {
  const removed = draft.tasks.find((t) => t.id === taskId);
  if (!removed) return;
  if (isClosedSprintTask(draft, removed)) throw Error("Completed sprint work is read-only.");
  removeLinks(draft, taskId);
  draft.tasks = draft.tasks.filter((t) => t.id !== taskId).map((t) => (t.parent === taskId ? (({ parent, ...rest }) => ({ ...rest, type: "Story" }))(t) : t));
});

export const moveStatus = (taskId, statusId, beforeId = null) => {
  const before = getWorkspace().tasks.find((t) => t.id === taskId);
  const target = findStatus(getWorkspace().projects.find((p) => p.id === before?.project), statusId);
  return warnIfBlocked(baseStatus(target) === "Done" ? [taskId] : [], run((draft) => {
    const task = draft.tasks.find((t) => t.id === taskId);
    if (isClosedSprintTask(draft, task)) throw Error("Completed sprint work is read-only.");
    const prevStatus = task.status;
    const project = draft.projects.find((p) => p.id === task.project), stage = task.stage;
    const moved = moveTask(draft, taskId, baseStatus(target), beforeId);
    const now = draft.tasks.find((t) => t.id === taskId);
    applyStatus(project, now, target.id);
    spawnNextRecurrence(draft, now, prevStatus);
    return moved || now.stage !== stage;
  }));
};
export const moveSprint = (taskId, sprintId, projectId, beforeId = null) => run((draft) => moveTaskToSprint(draft, taskId, sprintId, projectId, beforeId));
export const setSprint = (taskId, sprintId) => run((draft) => assignSprint(draft, taskId, sprintId));
export const setPoints = (taskId, value) => run((draft) => {
  const task = draft.tasks.find((t) => t.id === taskId), points = Number(value);
  if (!task || isClosedSprintTask(draft, task)) return;
  if (!Number.isInteger(points) || points < 0 || points > 999) throw Error("Story points must be a whole number from 0 to 999.");
  task.points = points;
});
export const setAssignee = (taskId, name) => run((draft) => {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task || isClosedSprintTask(draft, task)) return;
  task.assignee = normalizeAssignee(draft, task.project, name);
});

/** Applies one bulk action to the selected, visible, open work. @param {string[]} ids Task ids. @param {"status"|"assignee"|"sprint"} action Bulk kind. @param {string} value New value. @param {string} projectId Project. */
export const bulkApply = (ids, action, value, projectId) => {
  const target = action === "status" ? findStatus(getWorkspace().projects.find((p) => p.id === projectId), value) : null;
  return warnIfBlocked(target && baseStatus(target) === "Done" ? ids : [], run((draft) => {
    if (!target) return applyBulkFields(draft, ids, action, value);
    const project = draft.projects.find((p) => p.id === projectId), key = () => JSON.stringify(draft.tasks.map((t) => [t.id, t.status, t.stage]));
    const before = key();
    changeTaskStatuses(draft, ids, baseStatus(target), projectId);
    for (const task of draft.tasks) if (ids.includes(task.id) && task.project === projectId) applyStatus(project, task, target.id);
    return key() !== before;
  }));
};

export const makeSprint = (projectId, fields) => run((draft) => createSprint(draft, projectId, fields).id);
export const sprintTransition = (sprintId, action) => run((draft) => transitionSprint(draft, sprintId, action));
export const addLink = (projectId, title, url) => run((draft) => addDevelopmentLink(draft, projectId, title, url).id);
export const removeLink = (linkId) => run((draft) => { draft.developmentLinks = (draft.developmentLinks || []).filter((l) => l.id !== linkId); });
export const toggleStar = (kind, itemId) => run((draft) => {
  draft.starred ||= [];
  const at = draft.starred.findIndex((s) => s.kind === kind && s.id === itemId);
  if (at >= 0) draft.starred.splice(at, 1); else draft.starred.push({ kind, id: itemId });
});

// ---- Team ----
/** Adds people to the project (owner only), respecting the plan's seat limit. */
export const addPeople = (projectId, names) => run((draft) => {
  const p = project(draft, projectId);
  const trial = addMembers(structuredClone(p), names);
  assertSeatCapacity(projectSeats(trial), currentPlan());
  addMembers(p, names);
});
export const removePeople = (projectId, names) => run((draft) => { removeMembers(project(draft, projectId), names); });
export const removeEveryone = (projectId) => run((draft) => { removeAllMembers(project(draft, projectId)); });
export const invitePeople = (projectId, raw) => run((draft) => {
  const p = project(draft, projectId), plan = currentPlan();
  if (!plan.invitations) throw Error("Guest mode does not include invitations. Create a free account to invite teammates.");
  const emails = projectInviteEmails(raw);
  if (!emails.length) throw Error("Enter an email address to invite.");
  const taken = new Set((p.pendingInvites || []).map((i) => String(i.email).toLowerCase())), fresh = emails.filter((e) => !taken.has(e));
  assertSeatCapacity(projectSeats(p) + fresh.length, plan);
  const at = Date.now();
  p.pendingInvites = [...(p.pendingInvites || []), ...fresh.map((email, i) => ({ id: `${at}-invite-${i}`, email, status: "pending", createdAt: at }))];
});
export const cancelInvite = (projectId, inviteId) => run((draft) => { const p = project(draft, projectId); p.pendingInvites = (p.pendingInvites || []).filter((i) => i.id !== inviteId); });
export const setMemberRole = (projectId, memberName, roleId) => run((draft) => {
  const p = project(draft, projectId);
  if (!canManageLocalProject(p)) throw Error("Only the project owner can change roles.");
  p.memberRoles = { ...(p.memberRoles || {}), [String(memberName || "").trim()]: roleId };
});

export const saveProjectDetails = (projectId, fields) => run((draft) => {
  const p = project(draft, projectId), name = String(fields.name || "").trim();
  if (!name || name.length > 80) throw Error("Enter a project name of 1 to 80 characters.");
  Object.assign(p, { name, description: String(fields.description || "").trim().slice(0, 2000), icon: fields.icon, color: fields.color, iconPhoto: fields.iconPhoto || null });
});
export const deleteProject = (projectId) => run((draft) => {
  for (const key of Object.keys(draft)) {
    if (!Array.isArray(draft[key])) continue;
    draft[key] = key === "projects" ? draft[key].filter((p) => p.id !== projectId) : draft[key].filter((item) => !(item && item.project === projectId));
  }
});

// ---- Epics and types ----
export const newEpic = (projectId, fields) => run((draft) => createEpic(draft, projectId, fields, newId));
export const renameEpic = (projectId, epicId, fields) => run((draft) => updateEpic(draft, projectId, epicId, fields));
export const removeEpic = (projectId, epicId) => run((draft) => deleteEpic(draft, projectId, epicId));
export const newField = (projectId, values) => run((draft) => addField(draft, projectId, values));
export const dropField = (projectId, fieldId) => run((draft) => removeField(draft, projectId, fieldId));
export const newStatus = (projectId, values) => run((draft) => addStatus(draft, projectId, values));
export const editStatus = (projectId, id, changes) => run((draft) => updateStatus(draft, projectId, id, changes));
export const shiftStatus = (projectId, id, step) => run((draft) => reorderStatus(draft, projectId, id, step));
export const dropStatus = (projectId, id, moveTo) => {
  const result = run((draft) => removeStatus(draft, projectId, id, moveTo));
  return warnIfBlocked(result.value || [], result); // only the items this moved
};
export const newType = (projectId, name) => run((draft) => addWorkType(draft, projectId, name));
export const dropType = (projectId, name) => run((draft) => removeWorkType(draft, projectId, name));

/** Only the owner may delete work items (legacy rule). */
export const canDeleteIn = (project) => canManageLocalProject(project);
