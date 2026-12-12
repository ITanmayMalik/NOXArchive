import { esc } from "../store.js";
import { cropProfilePhoto } from "./profile-crop.js";
import { allowedPhotoFile } from "./profile.js";
import {currentPlan,assertProjectCapacity} from "./plans.js";
import { mutationKey, markCommitted, wasCommitted } from "./mutation-keys.js";
import { projectIconSvg, projectIconLabel } from "./project-icons.js";
import { PROJECT_ICONS, PROJECT_COLORS, projectTeammates, projectDraft, projectIcon } from "./project-create-data.js";
export { projectIcon } from "./project-create-data.js";

let activeCleanup = null;

/** Opens the project creation flow and owns its listeners until close or replacement. @param {object} options Host callbacks. @param {Function} options.getState Returns the current workspace. @param {Function} options.openDialog Opens the host modal. @param {Function} options.save Persists the workspace and returns success. @param {Function} options.onCreated Handles a successfully saved project. @param {Function} options.onNotice Displays local status. @returns {Function} Cleanup callback. */
export function openProjectCreate({ getState, openDialog, save, onCreated, onNotice }) {
  activeCleanup?.();
  assertProjectCapacity(getState());
  const controller = new AbortController(), { signal } = controller;
  let draftIcon = PROJECT_ICONS[0], draftColor = PROJECT_COLORS[0], draftPhoto = null, cropping = false, saving = false;
  const plan=currentPlan(),teammates=!plan.invitations?[]:projectTeammates(getState());
  openDialog("Create project", `<form id="project-form" class="project-create-form">
    <section aria-labelledby="project-create-details"><h3 id="project-create-details">Project</h3>
      <div class="project-create-identity"><span id="project-create-preview">${projectIcon({})}</span><details class="project-icon-picker"><summary>Choose icon</summary><div class="project-icon-options">
      <div class="project-icon-grid" role="group" aria-label="Project symbol">${PROJECT_ICONS.map((glyph, index) => `<button type="button" data-project-icon="${index}" aria-label="${esc(projectIconLabel(glyph))}" title="${esc(projectIconLabel(glyph))}" aria-pressed="${index === 0}">${projectIconSvg(glyph)}</button>`).join("")}</div>
      <div class="project-color-grid" role="group" aria-label="Project color">${PROJECT_COLORS.map(color => `<button type="button" class="${color}" data-project-color="${color}" aria-label="${color}" aria-pressed="${color === "violet"}"><span aria-hidden="true"></span></button>`).join("")}</div>
      </div></details><label class="button secondary project-image-upload">Upload image<input type="file" id="project-icon-file" accept="image/jpeg,image/png,image/webp" aria-label="Upload project image"></label><button type="button" id="project-remove-photo" class="text-link" hidden>Remove photo</button></div>
      <label>Project name<input name="name" required maxlength="80" autocomplete="off" placeholder="e.g. Website launch"></label>
      <label>Description <span class="muted">(optional)</span><textarea name="description" maxlength="240" rows="2" placeholder="What will your team work on?"></textarea></label>
    </section>${!plan.invitations?'<p class="project-create-help">Your plan does not include invitations. Premium or Business is required to invite teammates.</p>':`<section aria-labelledby="project-create-people"><h3 id="project-create-people">People <span class="muted">(optional)</span></h3>
      ${teammates.length ? `<fieldset class="project-teammate-picker"><legend>Add workspace teammates</legend>${teammates.map((name, index) => `<label><input type="checkbox" name="teammate" value="${index}"><span>${esc(name)}</span></label>`).join("")}</fieldset>` : '<p class="project-create-help">You can invite teammates to your project later.</p>'}
      <label>Invite by email<textarea name="emails" rows="2" maxlength="6000" spellcheck="false" autocomplete="off" placeholder="teammate@example.com, another@example.com" aria-describedby="project-email-help"></textarea></label>
      <p class="project-create-help" id="project-email-help">Separate addresses with commas. Invitations count toward the project member limit.</p>
      <p class="project-pending-notice">Email invitations are saved as pending in this local preview; delivery is not connected.</p>
    </section>`}<p id="project-create-error" role="alert" tabindex="-1"></p><div class="modal-actions"><button type="button" class="button secondary" id="project-create-cancel">Cancel</button><button type="submit" class="button primary">Create project</button></div></form>`);
  const modal = document.querySelector("#modal"), form = modal.querySelector("#project-form"), errorBox = form.querySelector("#project-create-error");
  modal.classList.add("project-create-dialog");

  /** Releases dialog-owned listeners and presentation without altering host state. */
  function cleanup() {
    controller.abort(); modal.classList.remove("project-create-dialog");
    if (activeCleanup === cleanup) activeCleanup = null;
  }
  activeCleanup = cleanup;
  modal.addEventListener("close", cleanup, { signal, once: true });

  /** Refreshes the identity badge and selected option states. */
  function preview() {
    form.querySelector("#project-create-preview").innerHTML = projectIcon({ icon: draftIcon, color: draftColor, iconPhoto: draftPhoto });
    form.querySelectorAll("[data-project-icon]").forEach(button => button.setAttribute("aria-pressed", String(!draftPhoto && PROJECT_ICONS[Number(button.dataset.projectIcon)] === draftIcon)));
    form.querySelectorAll("[data-project-color]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.projectColor === draftColor)));
    form.querySelector("#project-remove-photo").hidden = !draftPhoto;
  }
  /** Displays a recoverable validation or persistence error. @param {string} message User-facing explanation. */
  function error(message) { errorBox.textContent = message; errorBox.focus(); }
  /** Handles symbol, color, photo removal and cancellation controls. @param {MouseEvent} event Dialog click. */
  function click(event) {
    const button = event.target.closest("button"); if (!button) return;
    if (button.id === "project-create-cancel") modal.close();
    if (button.dataset.projectIcon !== undefined) { draftIcon = PROJECT_ICONS[Number(button.dataset.projectIcon)] || PROJECT_ICONS[0]; draftPhoto = null; preview(); }
    if (PROJECT_COLORS.includes(button.dataset.projectColor)) { draftColor = button.dataset.projectColor; preview(); }
    if (button.id === "project-remove-photo") { draftPhoto = null; preview(); }
  }
  form.addEventListener("click", click, { signal });
  /** Crops a bounded upload while preserving the other project form fields. @param {Event} event File selection. @returns {Promise<void>} Completion. */
  async function upload(event) {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file || cropping) return;
    if (!allowedPhotoFile(file)) { error("Choose a JPEG, PNG or WebP image up to 8 MB."); return; }
    cropping = true; form.querySelector('[type="submit"]').disabled = true;
    try { const result = await cropProfilePhoto(file, { title: "Adjust project icon" }); if (!signal.aborted && result) { draftPhoto = result; preview(); } }
    catch (reason) { if (!signal.aborted) error(reason.message || "This image could not be processed."); }
    finally { cropping = false; if (!signal.aborted) form.querySelector('[type="submit"]').disabled = false; }
  }
  form.querySelector("#project-icon-file").addEventListener("change", upload, { signal });
  /** Commits once, restoring the original project collection if local persistence fails. @param {SubmitEvent} event Form submission. */
  function submit(event) {
    event.preventDefault(); event.stopImmediatePropagation();
    if (saving || cropping || wasCommitted(form)) return;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = new FormData(form), state = getState(); let fields;
    try { fields = projectDraft({ name: data.get("name"), description: data.get("description"), members: data.getAll("teammate").map(index => teammates[Number(index)]), emails: data.get("emails"), icon: draftIcon, color: draftColor, iconPhoto: draftPhoto }, state); }
    catch (reason) { error(reason.message); return; }
    const operation = mutationKey(form, fields), { emails, ...details } = fields;
    if (state.projects.some(project => project.id === operation)) { markCommitted(form); return; }
    const createdAt = Date.now(), project = { ...details, id: operation, clientMutationId: operation, createdAt, pendingInvites: emails.map((email, index) => ({ id: `${operation}-invite-${index}`, email, status: "pending", createdAt })) };
    const previous = state.projects; saving = true; state.projects = [...previous, project];
    let success = false;
    try { success = save() !== false; } catch { success = false; }
    saving = false;
    if (!success) { state.projects = previous; error("Your project could not be saved. Your entries are still here; free local storage and try again."); return; }
    markCommitted(form); errorBox.textContent = "";
    onCreated?.(project);
    if (!onCreated) { modal.close(); onNotice?.("Project created."); }
  }
  form.addEventListener("submit", submit, { capture: true, signal });
  return cleanup;
}

