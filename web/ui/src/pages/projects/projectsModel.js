// Projects page data rules. The validation, icon, plan and persistence logic is the legacy framework-free code.
import { save as saveWorkspace } from "../../../../dist/store.js";
import { toggledShortcutRecords } from "../../../../dist/features/workspace-shortcuts.js";
import { mutationKey } from "../../../../dist/features/mutation-keys.js";
import { projectDraft } from "../../../../dist/features/project-create-data.js";
import { assertProjectCapacity } from "../../../../dist/features/plans.js";
import { getWorkspace, update } from "../../core/workspace.js";

let toastTimer = 0;
/** Shows a message in the shell's #toast element, as the legacy toast() helper did.
 * @param {string} message Text, set as a text node. */
export function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  const span = document.createElement("span");
  span.textContent = message;
  toast.replaceChildren(span);
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3000);
}

/** Groups tasks by their project id. @param {Array} tasks Workspace tasks. @returns {Map<string, Array>} Tasks per project. */
export function groupTasksByProject(tasks) {
  const groups = new Map();
  for (const task of tasks) {
    if (!groups.has(task.project)) groups.set(task.project, []);
    groups.get(task.project).push(task);
  }
  return groups;
}

/** Writes top-level workspace fields only after the same save used by the app succeeds, so a failed save leaves state unchanged.
 * @param {object} patch Top-level workspace fields to set. @returns {boolean} Whether the save succeeded. */
function commitWorkspacePatch(patch) {
  const candidate = { ...structuredClone(getWorkspace()), ...patch };
  if (!saveWorkspace(candidate)) return false;
  update((draft) => Object.assign(draft, patch));
  return true;
}

/** Stars or unstars a project. @param {string} id Project id. @returns {string} Status message for the page. */
export function toggleProjectStar(id) {
  const next = toggledShortcutRecords(getWorkspace(), "project", id);
  if (!next) return "That item is no longer available.";
  if (!commitWorkspacePatch({ starred: next.records })) return "Could not save starred items. The change was undone.";
  return next.added ? "Added to Starred." : "Removed from Starred.";
}

/** Throws when the current plan cannot add another project. Used before opening the create dialog. */
export function ensureProjectCapacity() {
  assertProjectCapacity(getWorkspace());
}

/** Validates a draft and saves a new project. Throws the legacy user-facing message on any failure.
 * @param {object} draft Form values. @param {object} owner Stable identity for this dialog's idempotency key.
 * @returns {object} The saved project (or the already-saved project when this draft was committed before). */
export function saveNewProject(draft, owner) {
  const state = getWorkspace();
  const fields = projectDraft(draft, state);
  const id = mutationKey(owner, fields);
  const existing = state.projects.find((project) => project.id === id);
  if (existing) return existing;
  const { emails, ...details } = fields;
  const createdAt = Date.now();
  const project = {
    ...details,
    id,
    clientMutationId: id,
    createdAt,
    pendingInvites: emails.map((email, index) => ({ id: `${id}-invite-${index}`, email, status: "pending", createdAt })),
  };
  if (!commitWorkspacePatch({ projects: [...state.projects, project] })) {
    throw Error("Your project could not be saved. Your entries are still here; free local storage and try again.");
  }
  return project;
}
