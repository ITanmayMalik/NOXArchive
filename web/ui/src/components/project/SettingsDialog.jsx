// Project settings: legacy markup (project-settings.js), reduced to General + Team inside one fixed-size dialog.
import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "../../core/workspace.js";
import { PROJECT_ICONS, PROJECT_COLORS, projectTeammates } from "../../../../dist/features/project-create-data.js";
import { projectIconLabel, projectIconSvg, resolveProjectIcon } from "../../../../dist/features/project-icons.js";
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { currentPlan, projectSeats } from "../../../../dist/features/plans.js";
import { initials } from "../../../../dist/store.js";
import { projectMembers, ownerName, memberName, memberKey } from "../../pages/project/members.js";
import { addPeople, removePeople, removeEveryone, invitePeople, cancelInvite, saveProjectDetails, deleteProject } from "../../pages/project/actions.js";
import { Modal, ProjectMark } from "./legacy.jsx";
import { svgElement } from "./svg.jsx";

const TABS = [["general", "General"], ["team", "Team"]];
const keys = { ArrowRight: 1, ArrowLeft: -1 };

export default function SettingsDialog({ projectId, initialTab = "general", onClose, onSaved }) {
  const navigate = useNavigate(), uid = useId().replace(/:/g, "");
  const project = useWorkspace((s) => s.projects.find((p) => p.id === projectId));
  const directs = useWorkspace((s) => s.directs);
  const [tab, setTab] = useState(initialTab);
  const [draft, setDraft] = useState(() => ({ name: project?.name || "", description: project?.description || "", icon: resolveProjectIcon(project?.icon) || project?.icon || PROJECT_ICONS[0], color: project?.color || PROJECT_COLORS[0] }));
  const [confirmText, setConfirmText] = useState(""), [error, setError] = useState(""), [email, setEmail] = useState("");
  if (!project) return null;
  const owner = canManageLocalProject(project), ownerLabel = ownerName(project);
  const members = projectMembers(project);                     // derived every render; the count is members.length
  const present = new Set(members.map(memberKey)), addable = projectTeammates({ directs }).filter((n) => !present.has(memberKey(n)));
  const invites = (project.pendingInvites || []).filter((i) => i.status === "pending"), plan = currentPlan();
  const result = (r) => { setError(r.ok ? "" : r.message); return r; };
  const onTabKey = (e) => { if (!(e.key in keys)) return; e.preventDefault(); const i = TABS.findIndex(([k]) => k === tab), n = TABS[(i + keys[e.key] + TABS.length) % TABS.length][0]; setTab(n); setError(""); requestAnimationFrame(() => document.getElementById(`${uid}-${n}`)?.focus()); };
  const roleOf = (m) => (memberKey(m) === memberKey(ownerLabel) ? "Owner" : "Member");
  const person = (m, action) => <li key={memberKey(m)}><span className="avatar blue" aria-hidden="true">{initials(memberName(m))}</span><span className="project-team-name"><strong>{memberName(m)}</strong><small>{roleOf(m)}</small></span>{action}</li>;
  const people = <div className="project-team-panel" aria-label="People">
    <h3>People <span className="muted" data-testid="member-count">({members.length})</span></h3>
    <ul className="project-team-list">{members.map((m) => person(m, owner && roleOf(m) !== "Owner" ? <button type="button" className="button secondary" aria-label={`Remove ${memberName(m)} from this project`} onClick={() => result(removePeople(projectId, [memberName(m)]))}>Remove</button> : null))}</ul>
    {owner ? <div className="project-team-add"><h4>Add people</h4>{addable.length ? <div className="project-team-chips">{addable.map((n) => <button key={n} type="button" className="button secondary" onClick={() => result(addPeople(projectId, [n]))}>+ {n}</button>)}</div> : null}
      <div className="project-team-chips"><button type="button" className="button secondary" disabled={!addable.length} onClick={() => result(addPeople(projectId, addable))}>Add all</button><button type="button" className="button secondary" disabled={members.length < 2} onClick={() => result(removeEveryone(projectId))}>Remove all</button></div></div>
      : <p className="muted">Only the owner ({ownerLabel}) can add or remove people.</p>}
  </div>;
  const submit = (e) => { e.preventDefault(); const r = result(saveProjectDetails(projectId, draft)); if (r.ok) { onClose(); onSaved?.(); } };
  const general = owner ? <>
    <form id="project-settings-form" className="project-settings" onSubmit={submit}>
      <div className="project-settings-preview"><span id="project-settings-badge"><ProjectMark project={{ ...project, ...draft }} /></span><strong>{draft.name || project.name}</strong></div>
      <label>Project name<input name="name" required maxLength={80} autoComplete="off" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
      <label>Description <span className="muted">(optional)</span><textarea name="description" maxLength={2000} rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
      <fieldset className="project-settings-appearance"><legend>Icon and color</legend>
        <div className="project-icon-grid" role="group" aria-label="Project symbol">{PROJECT_ICONS.map((g) => <button key={g} type="button" aria-label={projectIconLabel(g)} title={projectIconLabel(g)} aria-pressed={g === draft.icon} onClick={() => setDraft({ ...draft, icon: g })}>{svgElement(projectIconSvg(g))}</button>)}</div>
        <div className="project-color-grid" role="group" aria-label="Project color">{PROJECT_COLORS.map((c) => <button key={c} type="button" className={c} aria-label={c} aria-pressed={c === draft.color} onClick={() => setDraft({ ...draft, color: c })}><span aria-hidden="true"></span></button>)}</div></fieldset>
    </form>
    {people}
    <section className="project-danger" aria-labelledby="project-danger-title"><h3 id="project-danger-title">Delete project</h3><p>This permanently removes the project, its work items, notes and sprints. Type “{project.name}” to confirm.</p>
      <div className="project-danger-row"><input name="confirm" autoComplete="off" aria-label="Type the project name to confirm" placeholder={project.name} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /><button type="button" className="button danger" disabled={confirmText !== project.name} onClick={() => { const r = result(deleteProject(projectId)); if (r.ok) { onClose(); navigate("/projects"); } }}>Delete project</button></div></section>
  </> : <div className="project-settings"><div className="project-settings-preview"><ProjectMark project={project} /><strong>{project.name}</strong></div><p>{project.description || "No description yet."}</p>{people}<p className="muted">Only the project owner (<strong>{ownerLabel}</strong>) can change these settings or delete this project.</p></div>;
  const team = <div className="project-team-panel">
    <h3>Members <span className="muted">({members.length})</span></h3><ul className="project-team-list">{members.map((m) => person(m, null))}</ul>
    <h3>Pending invitations <span className="muted">({invites.length})</span></h3>
    {invites.length ? <ul className="project-team-list">{invites.map((i) => <li key={i.id}><span className="avatar" aria-hidden="true">@</span><span className="project-team-name"><strong>{i.email}</strong><small>Invitation pending</small></span>{owner ? <button type="button" className="button secondary" aria-label={`Cancel invitation for ${i.email}`} onClick={() => result(cancelInvite(projectId, i.id))}>Cancel</button> : null}</li>)}</ul> : <p className="muted">No pending invitations.</p>}
    {owner ? <div className="project-team-add"><h4>Invite by email</h4><div className="project-team-invite"><input type="text" id="project-team-email" autoComplete="off" maxLength={254} placeholder="Invite by email" aria-label="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (result(invitePeople(projectId, email)).ok) setEmail(""); } }} /><button type="button" className="button primary" disabled={!plan.invitations} onClick={() => { if (result(invitePeople(projectId, email)).ok) setEmail(""); }}>Invite</button></div>
      <p className="muted">{plan.invitations ? "" : "Your plan does not include invitations. "}{projectSeats(project)} {plan.members === null ? "seats used" : `of ${plan.members} seats used`}, including the owner and pending invitations.</p></div> : <p className="muted">Only the owner ({ownerLabel}) can invite people.</p>}
  </div>;
  return (
    <Modal title="Project settings" onClose={onClose} fixed>
      <div className="project-settings-tabs" role="tablist" aria-label="Project settings" onKeyDown={onTabKey}>{TABS.map(([k, l]) => <button key={k} type="button" role="tab" id={`${uid}-${k}`} aria-controls={`${uid}-panel`} aria-selected={k === tab} tabIndex={k === tab ? 0 : -1} onClick={() => { setTab(k); setError(""); }}>{l}</button>)}</div>
      <div className="project-settings-scroll" role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${tab}`}>{tab === "general" ? general : team}</div>
      <p id="project-settings-error" role="alert">{error}</p>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={() => document.getElementById("modal").close()}>{tab === "general" && owner ? "Cancel" : "Close"}</button>{tab === "general" && owner ? <button type="submit" form="project-settings-form" className="button primary">Save changes</button> : null}</div>
    </Modal>
  );
}
