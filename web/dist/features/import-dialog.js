import { esc } from "../store.js";
import { readImportFiles } from "./imports.js";
import {currentPlan} from "./plans.js";

/**
 * Confirms a file import destination and displays progress and per-file/row failures.
 * @param {object} options Host callbacks and the immutable selection from a picker or native drop.
 * @param {Array<File>} options.files Selected files.
 * @param {string|undefined} options.project Suggested destination when dropped on a project.
 * @param {Function} options.getState Supplies the latest workspace.
 * @param {Function} options.openDialog Opens the host's native modal.
 * @param {Function} options.onCommit Atomically persists successful notes/tasks and queues Undo.
 * @param {Array<object>} options.initialFailures Files that failed before parsing, such as denied Drive downloads.
 */
export function showImportDialog({files, project, getState, openDialog, onCommit, initialFailures=[]}) {
  const projects = getState().projects.filter(item=>!item.cloudChatOnly);
  const plan=currentPlan();
  const selected = projects.some(item => item.id === project) ? project : "";
  openDialog("Import files", `<p>Import documents into Personal docs or a project. CSV task imports need a project.</p>
    <form id="import-form"><label>Save to<select id="import-project" required><option value="__personal__" ${selected ? "" : "selected"}>Personal docs · No project</option>${projects.map(item=>`<option value="${esc(item.id)}" ${selected === item.id ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select></label>
    <ul class="import-file-list">${files.map(file=>`<li>${esc(file.name)}</li>`).join("")}</ul>
    <p class="muted">${plan.name} · Up to 20 files · ${plan.importBytes/1_000_000} MB per file / note · Up to 500 tasks per batch</p><div id="import-progress" role="status" aria-live="polite"></div>
    <div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary" id="confirm-import">Import files</button></div></form>`);
  const modal = document.querySelector("#modal");
  const form = modal.querySelector("#import-form");
  let busy = false;
  /** Blocks Escape only while selected files are being read and committed. @param {Event} event Native dialog cancel. */
  function cancel(event) { if (busy) event.preventDefault(); }
  modal.addEventListener("cancel", cancel);
  modal.addEventListener("close", () => modal.removeEventListener("cancel", cancel), {once:true});
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    const choice = form.querySelector("#import-project").value,destination=choice==="__personal__"?"":choice;
    busy = true;
    form.querySelectorAll("button,select").forEach(control => control.disabled = true);
    modal.querySelector('.modal-heading [data-action="close-modal"]').disabled = true;
    const progress = form.querySelector("#import-progress");
    try {
      const result = await readImportFiles(files, (index,total,name) => {
        progress.textContent = `Reading ${index} of ${total}: ${name}`;
      },{maxFileBytes:plan.importBytes,maxNoteBytes:plan.noteBytes});
      result.failures.unshift(...initialFailures);
      if(!destination&&result.tasks.length){result.failures.push(...result.tasks.map(task=>({name:task.title||"CSV task",reason:"Tasks need a project. Choose a project to import this task."})));result.tasks=[];}
      const hasContent = result.notes.length + result.tasks.length > 0;
      const saved = hasContent && onCommit(result, destination);
      const count = saved ? `${result.notes.length} ${result.notes.length === 1 ? "note" : "notes"} and ${result.tasks.length} ${result.tasks.length === 1 ? "task" : "tasks"} imported.` : "No changes were saved.";
      modal.querySelector("#modal-title").textContent = saved ? "Import complete" : "Import needs attention";
      form.innerHTML = `<p role="status">${count}</p>${hasContent && !saved ? '<p class="danger">The import could not be saved. Browser storage may be full or unavailable. Your existing data is unchanged.</p>' : ""}
        ${result.failures.length ? `<h3>${result.failures.length} skipped or failed</h3><ul class="import-report-list">${result.failures.map(failure=>`<li><strong>${esc(failure.name)}</strong><span>${esc(failure.reason)}</span></li>`).join("")}</ul>` : ""}
        <div class="modal-actions">${saved ? '<button type="button" class="button secondary" data-action="undo-import">Undo import</button>' : ""}<button type="button" class="button primary" data-action="close-modal">Done</button></div>`;
    } catch {
      progress.textContent = "These files could not be read. Your existing data is unchanged. Close this dialog and choose the files again.";
      form.querySelectorAll("button,select").forEach(control => control.disabled = false);
    } finally {
      busy = false;
      modal.querySelector('.modal-heading [data-action="close-modal"]').disabled = false;
    }
  });
}
