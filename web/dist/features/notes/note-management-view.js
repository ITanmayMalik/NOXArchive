import { esc } from "../../store.js";
import { icon } from "../../icons.js";
import { noteLabel, noteDestinations } from "./note-management-data.js";

/** Renders a compact row entry point without crowding document names. @param {object} note Document. @returns {string} Action button. */
export function noteActionsButton(note) {
  return `<button class="icon-button note-manage-button" type="button" data-note-action="options" data-note-id="${esc(note.id)}" aria-label="Actions for ${esc(noteLabel(note))}" title="Document actions">${icon("more")}</button>`;
}
/** Renders File menu actions for the current document. @param {object} note Document. @returns {string} Menu buttons. */
export function noteFileActions(note) {
  return `<button type="button" data-note-action="move" data-note-id="${esc(note.id)}">Move to project…</button><button type="button" class="danger" data-note-action="delete" data-note-id="${esc(note.id)}">Delete document…</button>`;
}
/** Offers document-specific actions with a clear, escaped identity. @param {object} note Document. @returns {string} Action dialog content. */
export function noteOptionsView(note) {
  return `<section class="note-management"><p class="note-management-title">${esc(noteLabel(note))}</p><div class="note-management-options"><button class="button secondary" data-note-action="move" data-note-id="${esc(note.id)}">${icon("projects")} Move to project</button><button class="button secondary danger" data-note-action="delete" data-note-id="${esc(note.id)}">${icon("close")} Delete document</button></div></section>`;
}
/** Presents available locations, including moving a project note back to Personal docs. @param {object} state Workspace. @param {object} note Document. @returns {string} Move form. */
export function noteMoveView(state, note) {
  const projects = noteDestinations(state);
  return `<form id="note-move-form" class="note-management" data-note-id="${esc(note.id)}"><p class="note-management-title">${esc(noteLabel(note))}</p><label for="note-destination">Move to<select id="note-destination" name="project"><option value="" ${!note.project ? "selected" : ""}>Personal docs · No project</option>${projects.map((project) => `<option value="${esc(project.id)}" ${note.project === project.id ? "selected" : ""}>${esc(project.name)}</option>`).join("")}</select></label><p class="muted">Your formatting, author and comments stay with this document. It will appear at the top level of the destination.</p>${!projects.length ? '<p>No projects yet. <a href="#projects" data-note-projects>Create a project</a> to add a project destination.</p>' : ""}<p class="form-error" role="alert" id="note-management-error"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary" type="submit">Move document</button></div></form>`;
}
/** Requires an explicit destructive confirmation before deletion, with a subsequent Undo. @param {object} note Document. @returns {string} Confirmation content. */
export function noteDeleteView(note) {
  return `<section class="note-management"><p>Delete <strong>${esc(noteLabel(note))}</strong>?</p><p class="muted">The document and its comments will be removed. You can restore it using Undo.</p><p class="form-error" role="alert" id="note-management-error"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Keep document</button><button type="button" class="button primary" data-note-action="confirm-delete" data-note-id="${esc(note.id)}">Delete document</button></div></section>`;
}
