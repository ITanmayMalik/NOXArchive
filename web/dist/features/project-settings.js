import { esc } from "../store.js";
import { projectIconSvg, projectIconLabel, resolveProjectIcon } from "./project-icons.js";
import { PROJECT_ICONS, PROJECT_COLORS, projectIcon } from "./project-create-data.js";
import { canManageLocalProject } from "./cloud/project-ownership.js";
import { projectTeammates, projectInviteEmails } from "./project-create-data.js";
import { currentPlan, projectSeats, assertSeatCapacity } from "./plans.js";

/** Settings dialog for a project: owners edit identity or delete it; members see who to ask. @param {object} options Host integration. @param {Function} options.getState Current workspace. @param {Function} options.openDialog Opens the host modal. @param {Function} options.save Persists state, returning false on failure. @param {Function} options.onChange Re-renders. @param {Function} options.onNotice Shows a toast. */
export function bindProjectSettings({ getState, openDialog, save, onChange, onNotice }) {
  const grid = (draft) => `<div class="project-icon-grid" role="group" aria-label="Project symbol">${PROJECT_ICONS.map((glyph, i) => `<button type="button" data-set-icon="${i}" aria-label="${esc(projectIconLabel(glyph))}" title="${esc(projectIconLabel(glyph))}" aria-pressed="${glyph === draft.icon}">${projectIconSvg(glyph)}</button>`).join("")}</div><div class="project-color-grid" role="group" aria-label="Project color">${PROJECT_COLORS.map(c => `<button type="button" class="${c}" data-set-color="${c}" aria-label="${c}" aria-pressed="${c === draft.color}"><span aria-hidden="true"></span></button>`).join("")}</div>`;
  const initials = name => String(name).split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase() || "?";
  const teamPanel = (project, owner, state) => {
    const members = [...new Set([project.owner || "You", ...(project.members || [])])], invites = (project.pendingInvites || []).filter(i => i.status === "pending");
    const addable = projectTeammates(state).filter(name => !members.includes(name));
    return `<div class="project-team-panel"><ul class="project-team-list">${members.map(name => { const isOwner = name === (project.owner || "You"); return `<li><span class="avatar blue" aria-hidden="true">${esc(initials(name))}</span><span class="project-team-name"><strong>${esc(name)}</strong><small>${isOwner ? "Owner" : "Member"}</small></span>${owner && !isOwner ? `<button type="button" class="button secondary" data-team-remove="${esc(name)}" aria-label="Remove ${esc(name)} from this project">Remove</button>` : ""}</li>`; }).join("")}${invites.map(i => `<li><span class="avatar" aria-hidden="true">@</span><span class="project-team-name"><strong>${esc(i.email)}</strong><small>Invitation pending</small></span>${owner ? `<button type="button" class="button secondary" data-team-uninvite="${esc(i.id)}" aria-label="Cancel invitation for ${esc(i.email)}">Cancel</button>` : ""}</li>`).join("")}</ul>
      ${owner ? `<div class="project-team-add"><h4>Add people</h4>${addable.length ? `<div class="project-team-chips">${addable.map(name => `<button type="button" class="button secondary" data-team-add="${esc(name)}">+ ${esc(name)}</button>`).join("")}</div>` : ""}<div class="project-team-invite"><input type="text" id="project-team-email" autocomplete="off" placeholder="Invite by email" aria-label="Invite by email"><button type="button" class="button primary" data-team-invite>Invite</button></div></div>` : `<p class="muted">Only the owner (${esc(project.owner || "the owner")}) can add or remove people.</p>`}
      <p id="project-team-error" role="alert"></p></div>`;
  };
  const workspacePanel = (project, state) => {
    const notes = (state.notes || []).filter(n => n.project === project.id), tasks = (state.tasks || []).filter(t => t.project === project.id), sprints = (state.sprints || []).filter(x => x.project === project.id);
    const link = (href, label, detail) => `<a class="project-resource" href="${href}" data-settings-link><span><strong>${label}</strong><small>${detail}</small></span><span aria-hidden="true">›</span></a>`, base = `#project/${encodeURIComponent(project.id)}`;
    return `<div class="project-workspace-quick"><div class="project-resource-list">${link(`${base}/summary`, "Overview", "Project summary")}${link(`${base}/backlog`, "Backlog", `${tasks.filter(t => t.status !== "Done").length} unfinished work items`)}${link(`${base}/sprint`, "Sprints", `${sprints.length} ${sprints.length === 1 ? "sprint" : "sprints"}`)}${link(`${base}/docs`, "Documents", `${notes.length} saved ${notes.length === 1 ? "document" : "documents"}`)}${link(`#chats/${encodeURIComponent(project.id)}`, "Project chat", "Open the team conversation")}</div>
      ${notes.length ? `<h4>Notes</h4><ul class="project-note-links">${notes.slice(0, 8).map(n => `<li><a href="#note/${encodeURIComponent(n.id)}" data-settings-link>${esc(String(n.title || n.body || "").split("\n").find(l => l.trim())?.trim().slice(0, 80) || "Untitled note")}</a></li>`).join("")}</ul>${notes.length > 8 ? `<p class="muted">Showing 8 of ${notes.length}. <a href="${base}/docs" data-settings-link>See all documents</a></p>` : ""}` : ""}</div>`;
  };
  function open(id, tab = "general") {
    const state = getState(), project = state.projects.find(p => p.id === id); if (!project) return;
    const owner = canManageLocalProject(project);
    const draft = { icon: resolveProjectIcon(project.icon) || project.icon || PROJECT_ICONS[0], color: project.color || PROJECT_COLORS[0] };
    const tabs = [["general", "General"], ["team", `Team`], ["workspace", "Workspace"]];
    const general = owner ? `<form id="project-settings-form" class="project-settings" data-id="${esc(id)}">
      <div class="project-settings-preview"><span id="project-settings-badge">${projectIcon({ ...project, ...draft })}</span><strong>${esc(project.name)}</strong></div>
      <label>Project name<input name="name" required maxlength="80" autocomplete="off" value="${esc(project.name)}"></label>
      <label>Description <span class="muted">(optional)</span><textarea name="description" maxlength="240" rows="3">${esc(project.description || "")}</textarea></label>
      <fieldset class="project-settings-appearance"><legend>Icon and color</legend>${grid(draft)}</fieldset>
      <p id="project-settings-error" role="alert"></p>
      <div class="modal-actions"><button type="button" class="button secondary" data-settings-cancel>Cancel</button><button type="submit" class="button primary">Save changes</button></div>
      <section class="project-danger" aria-labelledby="project-danger-title"><h3 id="project-danger-title">Delete project</h3><p>This permanently removes the project, its work items, notes and sprints. Type “${esc(project.name)}” to confirm.</p><div class="project-danger-row"><input name="confirm" autocomplete="off" aria-label="Type the project name to confirm" placeholder="${esc(project.name)}"><button type="button" class="button danger" data-delete-project disabled>Delete project</button></div></section></form>`
      : `<div class="project-settings"><div class="project-settings-preview">${projectIcon(project)}<strong>${esc(project.name)}</strong></div><p>${esc(project.description || "No description yet.")}</p><p class="muted">Only the project owner (<strong>${esc(project.owner || "the owner")}</strong>) can change these settings or delete this project.</p></div>`;
    openDialog("Project settings", `<div class="project-settings-tabs" role="tablist" aria-label="Project settings">${tabs.map(([key, label]) => `<button type="button" role="tab" id="pst-${key}" aria-controls="psp-${key}" aria-selected="${key === tab}" data-settings-tab="${key}">${label}</button>`).join("")}</div>
      <div id="psp-general" role="tabpanel" aria-labelledby="pst-general" ${tab === "general" ? "" : "hidden"}>${general}</div>
      <div id="psp-team" role="tabpanel" aria-labelledby="pst-team" ${tab === "team" ? "" : "hidden"}>${teamPanel(project, owner, state)}</div>
      <div id="psp-workspace" role="tabpanel" aria-labelledby="pst-workspace" ${tab === "workspace" ? "" : "hidden"}>${workspacePanel(project, state)}</div>`);
    const root = document.querySelector("#psp-general").parentElement, form = document.querySelector("#project-settings-form");
    const showTab = key => { root.querySelectorAll("[data-settings-tab]").forEach(t => t.setAttribute("aria-selected", String(t.dataset.settingsTab === key))); ["general", "team", "workspace"].forEach(k => { root.querySelector(`#psp-${k}`).hidden = k !== key; }); };
    const mutate = (change, failure) => {
      const before = { members: [...(project.members || [])], pendingInvites: structuredClone(project.pendingInvites || []) };
      try { change(); } catch (err) { document.querySelector("#project-team-error").textContent = err.message; return; }
      let ok = false; try { ok = save() !== false; } catch { ok = false; }
      if (!ok) { Object.assign(project, before); document.querySelector("#project-team-error").textContent = failure; return; }
      document.querySelector("#psp-team").innerHTML = teamPanel(project, owner, getState()); onChange(); document.querySelector("#psp-team .project-team-add input")?.focus({ preventScroll: true });
    };
    root.addEventListener("click", e => {
      const b = e.target.closest("button, a"); if (!b) return;
      if (b.dataset.settingsTab) showTab(b.dataset.settingsTab);
      if (b.hasAttribute("data-settings-link")) document.querySelector("#modal").close();
      if (!owner) return;
      if (b.dataset.teamRemove) mutate(() => { project.members = (project.members || []).filter(name => name !== b.dataset.teamRemove); }, "That person could not be removed. Nothing was changed.");
      if (b.dataset.teamUninvite) mutate(() => { project.pendingInvites = (project.pendingInvites || []).filter(i => i.id !== b.dataset.teamUninvite); }, "The invitation could not be cancelled.");
      if (b.dataset.teamAdd) mutate(() => { assertSeatCapacity(projectSeats(project) + 1, currentPlan()); project.members = [...(project.members || []), b.dataset.teamAdd]; }, "That person could not be added. Nothing was changed.");
      if (b.hasAttribute("data-team-invite")) mutate(() => {
        const plan = currentPlan(); if (!plan.invitations) throw Error("Your plan does not include invitations. Premium or Business is required.");
        const emails = projectInviteEmails(document.querySelector("#project-team-email").value); if (!emails.length) throw Error("Enter an email address to invite.");
        const taken = new Set((project.pendingInvites || []).map(i => String(i.email).toLowerCase())), fresh = emails.filter(x => !taken.has(x));
        assertSeatCapacity(projectSeats(project) + fresh.length, plan); const at = Date.now();
        project.pendingInvites = [...(project.pendingInvites || []), ...fresh.map((email, i) => ({ id: `${at}-invite-${i}`, email, status: "pending", createdAt: at }))];
      }, "The invitation could not be saved. Nothing was changed.");
    });
    root.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "project-team-email") { e.preventDefault(); root.querySelector("[data-team-invite]")?.click(); } });
    if (!form) return;
    const refresh = () => {
      form.querySelector("#project-settings-badge").innerHTML = projectIcon({ ...project, ...draft });
      form.querySelectorAll("[data-set-icon]").forEach(b => b.setAttribute("aria-pressed", String(PROJECT_ICONS[+b.dataset.setIcon] === draft.icon)));
      form.querySelectorAll("[data-set-color]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.setColor === draft.color)));
    };
    form.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.setIcon !== undefined) { draft.icon = PROJECT_ICONS[+b.dataset.setIcon]; refresh(); }
      if (b.dataset.setColor) { draft.color = b.dataset.setColor; refresh(); }
      if (b.hasAttribute("data-settings-cancel")) document.querySelector("#modal").close();
      if (b.hasAttribute("data-delete-project")) remove(project);
    });
    form.elements.confirm.addEventListener("input", () => { form.querySelector("[data-delete-project]").disabled = form.elements.confirm.value !== project.name; });
    form.addEventListener("submit", e => {
      e.preventDefault(); e.stopPropagation();
      const name = form.elements.name.value.trim(), description = form.elements.description.value.trim(), error = form.querySelector("#project-settings-error");
      if (!name || name.length > 80) { error.textContent = "Enter a project name of 1 to 80 characters."; return; }
      const before = { name: project.name, description: project.description, icon: project.icon, color: project.color };
      Object.assign(project, { name, description, icon: draft.icon, color: draft.color });
      let ok = false; try { ok = save() !== false; } catch { ok = false; }
      if (!ok) { Object.assign(project, before); error.textContent = "Changes could not be saved. Your project was left as it was."; return; }
      document.querySelector("#modal").close(); onChange(); onNotice("Project settings saved.");
    }, true);
  }
  function remove(project) {
    const state = getState(), snapshot = {};
    for (const key of Object.keys(state)) if (Array.isArray(state[key])) snapshot[key] = state[key];
    const next = {};
    for (const key of Object.keys(snapshot)) next[key] = key === "projects" ? snapshot[key].filter(p => p.id !== project.id) : snapshot[key].some(i => i && i.project === project.id) ? snapshot[key].filter(i => !(i && i.project === project.id)) : snapshot[key];
    Object.assign(state, next);
    let ok = false; try { ok = save() !== false; } catch { ok = false; }
    if (!ok) { Object.assign(state, snapshot); document.querySelector("#project-settings-error").textContent = "The project could not be deleted. Nothing was changed."; return; }
    document.querySelector("#modal").close(); location.hash = "#projects"; onChange(); onNotice(`Deleted “${project.name}”.`);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest?.('[data-action="project-settings"],[data-action="project-team"]'); if (!b) return;
    e.stopImmediatePropagation(); open(b.dataset.id, b.dataset.action === "project-team" ? "team" : "general");
  }, true);
}
