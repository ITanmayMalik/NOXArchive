import { esc, id } from "../store.js";
import { PROJECT_COLORS } from "./project-create-data.js";
import { addWorkType, removeWorkType, createEpic, updateEpic, deleteEpic, projectWorkTypes, DEFAULT_WORK_TYPES } from "./work-classification.js";

/** Wires the Epics and Types dialogs on a project's Summary tab. @param {object} host Integration points. */
export function bindProjectClassification({ getState, openDialog, closeDialog, save, onChange, onNotice }) {
  const projectId = () => (location.hash.replace(/^#/, "").split("/")[0] === "project" ? decodeURIComponent(location.hash.replace(/^#/, "").split("/")[1] || "") : "");
  const swatches = (selected) => `<fieldset class="epic-colors"><legend>Color</legend>${PROJECT_COLORS.map((color) => `<label class="epic-swatch epic-c-${color}"><input type="radio" name="color" value="${color}" ${color === selected ? "checked" : ""}><span class="sr-only">${color}</span><i aria-hidden="true"></i></label>`).join("")}</fieldset>`;

  /** Runs a mutation, saving it or restoring the previous state on failure. @param {function(object):string} change Mutation returning a toast. @returns {boolean} Saved. */
  function commit(change) {
    const state = getState(), before = structuredClone({ projects: state.projects, tasks: state.tasks });
    try { const message = change(state); if (!save()) throw Error("Could not save. Your storage may be full."); closeDialog(); onChange(); if (message) onNotice(message); return true; }
    catch (error) { state.projects = before.projects; state.tasks = before.tasks; const out = document.querySelector("#classification-error"); if (out) out.textContent = error.message; else onNotice(error.message); return false; }
  }

  function epicDialog(epicId = "") {
    const state = getState(), project = state.projects.find((item) => item.id === projectId()); if (!project) return;
    const epic = epicId ? (project.epics || []).find((item) => item.id === epicId) : null;
    openDialog(epic ? "Edit epic" : "New epic", `<form id="epic-form" data-project="${esc(project.id)}" data-epic="${esc(epicId)}" class="classification-form"><label>Epic name<input name="name" required maxlength="60" autocomplete="off" value="${esc(epic?.name || "")}" placeholder="e.g. Public launch"></label>${swatches(epic?.color || PROJECT_COLORS[(project.epics || []).length % PROJECT_COLORS.length])}<p id="classification-error" role="alert"></p><div class="modal-actions">${epic ? '<button type="button" class="text-link danger" data-epic-delete>Delete epic</button>' : ""}<button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary">${epic ? "Save epic" : "Create epic"}</button></div></form>`);
  }

  function typesDialog() {
    const state = getState(), project = state.projects.find((item) => item.id === projectId()); if (!project) return;
    const rows = projectWorkTypes(project).map((name) => `<li><span>${esc(name)}</span>${DEFAULT_WORK_TYPES.includes(name) ? '<small class="muted">Built in</small>' : `<button type="button" class="text-link danger" data-type-remove="${esc(name)}" aria-label="Remove type ${esc(name)}">Remove</button>`}</li>`).join("");
    openDialog("Work item types", `<form id="type-form" data-project="${esc(project.id)}" class="classification-form"><p class="muted">Story, Task and Bug are built in. Add your own, such as Spike or Design. Removing a type moves its work items to Task.</p><ul class="type-manage">${rows}</ul><label>New type<input name="name" maxlength="24" autocomplete="off" placeholder="e.g. Spike"></label><p id="classification-error" role="alert"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Done</button><button class="button primary">Add type</button></div></form>`);
  }

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (target.closest?.("[data-epic-new]")) epicDialog();
    else if (target.closest?.("[data-epic-edit]")) epicDialog(target.closest("[data-epic-edit]").dataset.epicEdit);
    else if (target.closest?.("[data-types-manage]")) typesDialog();
    else if (target.closest?.("[data-epic-delete]")) {
      const form = target.closest("form"); if (!form || !confirm("Delete this epic? Its work items stay, just without an epic.")) return;
      commit((state) => { const moved = deleteEpic(state, form.dataset.project, form.dataset.epic); return `Epic deleted${moved ? ` · ${moved} work ${moved === 1 ? "item" : "items"} unlinked` : ""}.`; });
    } else if (target.closest?.("[data-type-remove]")) {
      const form = target.closest("form"), name = target.closest("[data-type-remove]").dataset.typeRemove;
      if (commit((state) => { const moved = removeWorkType(state, form.dataset.project, name); return `Type “${name}” removed${moved ? ` · ${moved} moved to Task` : ""}.`; })) typesDialog();
    }
  }, true);

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form.id !== "epic-form" && form.id !== "type-form") return;
    event.preventDefault(); event.stopImmediatePropagation();
    const data = new FormData(form);
    if (form.id === "epic-form") {
      commit((state) => {
        if (form.dataset.epic) { updateEpic(state, form.dataset.project, form.dataset.epic, { name: data.get("name"), color: data.get("color") }); return "Epic saved."; }
        createEpic(state, form.dataset.project, { name: data.get("name"), color: data.get("color") }, id); return "Epic created.";
      });
    } else {
      const name = String(data.get("name") || "").trim(); if (!name) { form.querySelector("#classification-error").textContent = "Enter a type name."; return; }
      if (commit((state) => `Type “${addWorkType(state, form.dataset.project, name)}” added.`)) typesDialog();
    }
  }, true);
}
