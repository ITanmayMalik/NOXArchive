// Project settings: sidebar-menu dialog matching Account & settings with General, Team, and Danger zone.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "../../core/workspace.js";
import { PROJECT_ICONS, PROJECT_COLORS, projectTeammates } from "../../../../dist/features/project-create-data.js";
import { projectIconLabel, projectIconSvg, resolveProjectIcon } from "../../../../dist/features/project-icons.js";
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { currentPlan, projectSeats } from "../../../../dist/features/plans.js";
import { availableRolesForPlan, canDefineCustomRoles, memberRole, roleLabel } from "../../../../dist/features/project-roles.js";
import { initials } from "../../../../dist/store.js";
import { projectMembers, ownerName, memberName, memberKey } from "../../pages/project/members.js";
import { addPeople, removePeople, invitePeople, cancelInvite, saveProjectDetails, deleteProject, setMemberRole } from "../../pages/project/actions.js";
import { cropProfilePhoto } from "../../../../dist/features/profile-crop.js";
import { allowedPhotoFile } from "../../../../dist/features/profile.js";
import { downloadWorkspaceExport } from "../../core/workspace-export.js";
import { Icon, Modal, ProjectMark } from "./legacy.jsx";
import { svgElement } from "./svg.jsx";
import HoldButton from "../HoldButton.jsx";

const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** A separate modal popup stacked above the settings dialog (own top-layer dialog, not part of its layout). */
function UnsavedPopup({ pending, onKeep, onDiscard, onSave }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return createPortal(
    <dialog ref={ref} className="unsaved-popup" aria-labelledby="unsaved-popup-title" onCancel={(e) => { e.preventDefault(); onKeep(); }} onClick={(e) => { if (e.target === e.currentTarget) onKeep(); }}>
      <div className="unsaved-card">
        <div className="unsaved-guard-copy"><strong id="unsaved-popup-title">Unsaved changes</strong><span>{pending.type === "close" ? "Save or discard your edits before closing?" : "Save or discard your edits before switching tabs?"}</span></div>
        <div className="unsaved-guard-actions">
          <button type="button" className="button ghost" onClick={onKeep}>Keep editing</button>
          <button type="button" className="button secondary unsaved-discard" onClick={onDiscard}>Discard</button>
          <button type="button" className="button primary" autoFocus onClick={onSave}>{pending.type === "close" ? "Save & close" : "Save & continue"}</button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

export default function SettingsDialog({ projectId, initialTab = "general", onClose, onSaved }) {
  const navigate = useNavigate(), uid = useId().replace(/:/g, "");
  const workspace = useWorkspace();
  const project = workspace.projects.find((p) => p.id === projectId);
  const directs = workspace.directs;
  const [rawTab, setTab] = useState(initialTab);
  const [draft, setDraft] = useState(() => ({
    name: project?.name || "",
    description: project?.description || "",
    icon: resolveProjectIcon(project?.icon) || project?.icon || PROJECT_ICONS[0],
    color: project?.color || PROJECT_COLORS[0],
    iconPhoto: project?.iconPhoto || null,
  }));
  const [logoMode, setLogoMode] = useState(!!project?.iconPhoto), [lastLogo, setLastLogo] = useState(project?.iconPhoto || null), [cropping, setCropping] = useState(false);
  const [confirmText, setConfirmText] = useState(""), [error, setError] = useState(""), [email, setEmail] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(null);
  const dirtyRef = useRef(false);
  if (!project) return null;

  const owner = canManageLocalProject(project), ownerLabel = ownerName(project);
  const savedDraft = {
    name: project.name || "",
    description: project.description || "",
    icon: resolveProjectIcon(project.icon) || project.icon || PROJECT_ICONS[0],
    color: project.color || PROJECT_COLORS[0],
    iconPhoto: project.iconPhoto || null,
  };
  const dirty = owner && (draft.name !== savedDraft.name || draft.description !== savedDraft.description || draft.icon !== savedDraft.icon || draft.color !== savedDraft.color || (draft.iconPhoto || null) !== savedDraft.iconPhoto);
  const chooseMode = (logo) => { setLogoMode(logo); updateDraft({ iconPhoto: logo ? lastLogo : null }); };
  const uploadLogo = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || cropping) return;
    if (!allowedPhotoFile(file)) { setError("Choose a JPEG, PNG or WebP image up to 8 MB."); return; }
    setCropping(true);
    try { const out = await cropProfilePhoto(file, { title: "Adjust project logo" }); if (out) { setLastLogo(out); setLogoMode(true); updateDraft({ iconPhoto: out }); setError(""); } }
    catch (reason) { setError(reason?.message || "This image could not be processed."); }
    finally { setCropping(false); }
  };
  dirtyRef.current = dirty;
  const tabs = owner
    ? [["general", "General", "note"], ["team", "Team", "users"], ["danger", "Danger zone", "trash"]]
    : [["general", "General", "note"], ["team", "Team", "users"]];
  const tab = tabs.some(([k]) => k === rawTab) ? rawTab : "general";

  const members = projectMembers(project);
  const present = new Set(members.map(memberKey)), addable = projectTeammates({ directs }).filter((n) => !present.has(memberKey(n)));
  const invites = (project.pendingInvites || []).filter((i) => i.status === "pending"), plan = currentPlan();
  const atMemberLimit = plan.members !== null && projectSeats(project) >= plan.members;
  const result = (r) => { setError(r.ok ? "" : r.message); return r; };
  const updateDraft = (patch) => { setDraft({ ...draft, ...patch }); setPending(null); };

  const requestTab = (next) => {
    if (next === tab) { setPending(null); return true; }
    if (dirtyRef.current) { setPending({ type: "tab", tab: next }); return false; }
    setTab(next); setError(""); setPending(null);
    return true;
  };
  const onTabKey = (e) => {
    if (!(e.key in keys) && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const index = tabs.findIndex(([k]) => k === tab);
    const targetIndex = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (index + keys[e.key] + tabs.length) % tabs.length;
    const next = tabs[targetIndex][0];
    if (requestTab(next)) requestAnimationFrame(() => document.getElementById(`${uid}-${next}`)?.focus());
  };

  const roleOf = (m) => roleLabel(project, memberRole(project, memberName(m)));
  const assignableRoles = availableRolesForPlan(plan.id).filter((r) => r !== "owner");
  const person = (m, action) => {
    const name = memberName(m), roleId = memberRole(project, name), isOwner = roleId === "owner";
    return (
      <li key={memberKey(m)}>
        <span className="avatar blue" aria-hidden="true">{initials(name)}</span>
        <span className="project-team-name"><strong>{name}</strong><small>{roleLabel(project, roleId)}</small></span>
        {owner && !isOwner ? (
          <select className="project-role-select" aria-label={`Role for ${name}`} value={assignableRoles.includes(roleId) ? roleId : "member"} onChange={(e) => result(setMemberRole(projectId, name, e.target.value))}>
            {assignableRoles.map((r) => <option key={r} value={r}>{roleLabel(project, r)}</option>)}
          </select>
        ) : null}
        {action}
      </li>
    );
  };

  const saveDetails = () => {
    const r = result(saveProjectDetails(projectId, draft));
    if (r.ok) { dirtyRef.current = false; setPending(null); onClose(); onSaved?.(); }
  };
  const requestClose = () => {
    if (!dirtyRef.current) { document.getElementById("modal")?.close(); return; }
    setPending({ type: "close" });
  };
  const discardAndContinue = () => {
    const action = pending;
    setDraft(savedDraft); setError(""); dirtyRef.current = false; setPending(null);
    if (action?.type === "tab") setTab(action.tab);
    else document.getElementById("modal")?.close();
  };
  const saveAndContinue = () => {
    const action = pending;
    const r = result(saveProjectDetails(projectId, draft));
    if (!r.ok) { setPending(null); return; }
    dirtyRef.current = false; setPending(null); onSaved?.();
    if (action?.type === "tab") setTab(action.tab);
    else onClose();
  };
  const submit = (e) => { e.preventDefault(); saveDetails(); };

  const generalPanel = owner ? (
    <div className="project-settings-panel">
      <header className="project-panel-heading">
        <div><h3>General</h3><p>Update your project name, description, symbol, and color.</p></div>
      </header>
      <form id="project-settings-form" className="project-settings" onSubmit={submit}>
        <section className="settings-card" aria-labelledby={`${uid}-details`}>
        <h4 id={`${uid}-details`}>Details</h4>
        <label>
          <span>Project name</span>
          <input name="name" required maxLength={80} autoComplete="off" value={draft.name} onChange={(e) => updateDraft({ name: e.target.value })} />
        </label>
        <label>
          <span>Description <small className="account-optional">Optional</small></span>
          <textarea name="description" maxLength={2000} rows={4} placeholder="What this project is about" value={draft.description} onChange={(e) => updateDraft({ description: e.target.value })} />
        </label>
        </section>
        <section className="settings-card" aria-labelledby={`${uid}-look`}>
        <h4 id={`${uid}-look`}>Appearance</h4>
        <div className="project-appearance-preview">
          <span id="project-settings-badge"><ProjectMark project={{ ...project, ...draft }} /></span>
          <div><strong>{draft.name || project.name}</strong><small>{logoMode && draft.iconPhoto ? "Your logo" : `${projectIconLabel(draft.icon)} · ${draft.color}`}</small></div>
        </div>
        <fieldset className="project-settings-appearance">
          <legend className="sr-only">Icon and color</legend>
          <div className="project-icon-source" role="group" aria-label="Icon source">
            <button type="button" aria-pressed={!logoMode} onClick={() => chooseMode(false)}>Symbol</button>
            <button type="button" aria-pressed={logoMode} onClick={() => chooseMode(true)}>Your logo</button>
          </div>
          {logoMode ? (
            <div className="project-logo-row">
              <label className="button secondary project-image-upload">
                {lastLogo ? "Replace logo" : "Upload logo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload project logo" onChange={uploadLogo} />
              </label>
              <small className="muted">JPEG, PNG or WebP. Switch back to Symbol any time; only one is used.</small>
            </div>
          ) : (
            <details className="project-appearance-menu">
              <summary><span>Symbol</span><b>{projectIconLabel(draft.icon)}</b></summary>
              <div className="project-icon-grid" role="group" aria-label="Project symbol">
                {PROJECT_ICONS.map((g) => (
                  <button key={g} type="button" aria-label={projectIconLabel(g)} title={projectIconLabel(g)} aria-pressed={g === draft.icon} onClick={(e) => { updateDraft({ icon: g }); e.currentTarget.closest("details").open = false; }}>
                    {svgElement(projectIconSvg(g))}
                  </button>
                ))}
              </div>
            </details>
          )}
          {!logoMode && (
          <details className="project-appearance-menu">
            <summary><span>Color</span><b className="project-color-name"><i className={`project-color-dot ${draft.color}`} aria-hidden="true"></i>{draft.color}</b></summary>
            <div className="project-color-grid" role="group" aria-label="Project color">
              {PROJECT_COLORS.map((c) => (
                <button key={c} type="button" className={c} aria-label={c} aria-pressed={c === draft.color} onClick={(e) => { updateDraft({ color: c }); e.currentTarget.closest("details").open = false; }}>
                  <span aria-hidden="true"></span>
                </button>
              ))}
            </div>
          </details>
          )}
        </fieldset>
        </section>
      </form>
      <section className="settings-card" aria-labelledby={`${uid}-export`}>
      <h4 id={`${uid}-export`}>Export</h4>
      <div className="project-export-box">
        <div>
          <strong>Portable project export</strong>
          <small className="muted">Download tasks, sprints, docs, sheets, and chat history as JSON on any plan (vault keys excluded). Scheduled cloud backups are coming soon for paid plans.</small>
        </div>
        <button type="button" className="button secondary" onClick={() => downloadWorkspaceExport(workspace, { projectId: project.id })}>Export project archive</button>
      </div>
      </section>
    </div>
  ) : (
    <div className="project-settings-panel">
      <header className="project-panel-heading">
        <div><h3>General</h3><p>Project details set by the owner.</p></div>
      </header>
      <div className="project-settings">
        <section className="settings-card"><h4>Details</h4>
        <div className="project-appearance-preview">
          <ProjectMark project={project} />
          <div><strong>{project.name}</strong><small>{project.description || "No description yet."}</small></div>
        </div>
        <p className="muted">Only the project owner (<strong>{ownerLabel}</strong>) can change these settings or delete this project.</p>
        </section>
        <div className="project-export-box">
          <div>
            <strong>Portable project export</strong>
            <small className="muted">Download your copy of this project’s tasks, docs, sheets, and chat history as JSON.</small>
          </div>
          <button type="button" className="button secondary" onClick={() => downloadWorkspaceExport(workspace, { projectId: project.id })}>Export project archive</button>
        </div>
      </div>
    </div>
  );

  const teamPanel = (
    <div className="project-settings-panel">
      <header className="project-panel-heading">
        <div><h3>Team</h3><p>Manage who can work on this project.</p></div>
        <span className="project-seats-pill">{projectSeats(project)} {plan.members === null ? "seats" : `of ${plan.members} seats`}</span>
      </header>
      <div className="project-team-panel">
        <section className="settings-card">
          <h4 className="project-team-section-title">Members <span className="muted" data-testid="member-count">({members.length})</span></h4>
          <ul className="project-team-list">
            {members.map((m) => person(m, owner && roleOf(m) !== "Owner"
              ? <button type="button" className="button secondary project-team-remove" aria-label={`Remove ${memberName(m)} from this project`} onClick={() => result(removePeople(projectId, [m]))}>Remove</button>
              : null))}
          </ul>
          <p className="muted" style={{ fontSize: "12.5px", marginTop: "8px" }}>
            {canDefineCustomRoles(plan.id)
              ? "Business plan: Owner, Admin, Member, Viewer, and Client guest roles available (custom roles & server-side enforcement coming with backend update)."
              : plan.priceCents > 0
                ? "Paid plan: Owner, Admin, Member, and Viewer roles available."
                : "Free plan: Owner and Member roles included. Upgrade to Premium or Business for Admin, Viewer, and Client guest roles."}
          </p>
        </section>
        {owner ? (
          <section className="settings-card project-team-card">
            <div className="project-team-add">
              <h4>Invite by email</h4>
              <div className="project-team-invite">
                <input type="text" id="project-team-email" autoComplete="off" maxLength={254} placeholder="teammate@example.com" aria-label="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (result(invitePeople(projectId, email)).ok) setEmail(""); } }} />
                <button type="button" className="button primary" disabled={!plan.invitations || atMemberLimit} onClick={() => { if (result(invitePeople(projectId, email)).ok) setEmail(""); }}>Invite</button>
              </div>
              {!plan.invitations && <p className="muted">Guest mode is local only. Create a free account to invite teammates by email.</p>}
              {plan.invitations && atMemberLimit && <p className="muted">This project reached the {plan.name} limit of {plan.members} people. Remove a member or upgrade to invite more.</p>}
            </div>
            {addable.length > 0 && (
              <div className="project-team-add">
                <h4>Add from workspace</h4>
                <div className="project-team-add-chips" role="group" aria-label="People you have worked with">
                  {addable.map((n) => (
                    <button key={n} type="button" className="project-team-chip" aria-label={`Add ${n}`} onClick={() => result(addPeople(projectId, [n]))}>
                      <span className="avatar tiny blue" aria-hidden="true">{initials(n)}</span>
                      <span>{n}</span>
                      <b aria-hidden="true">+ Add</b>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <p className="muted">Only the owner ({ownerLabel}) can add or remove people.</p>
        )}
        {invites.length > 0 && (
          <div>
            <h4 className="project-team-section-title">Pending invitations <span className="muted">({invites.length})</span></h4>
            <ul className="project-team-list">
              {invites.map((i) => (
                <li key={i.id}>
                  <span className="avatar" aria-hidden="true">@</span>
                  <span className="project-team-name"><strong>{i.email}</strong><small>Invitation pending</small></span>
                  {owner ? <button type="button" className="button secondary project-team-remove" aria-label={`Cancel invitation for ${i.email}`} onClick={() => result(cancelInvite(projectId, i.id))}>Cancel</button> : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );

  const dangerPanel = (
    <div className="project-settings-panel">
      <header className="project-panel-heading">
        <div><h3>Danger zone</h3><p>Permanent actions for this project.</p></div>
      </header>
      <section className="project-danger" aria-labelledby="project-danger-title">
        <h4 id="project-danger-title">Delete project</h4>
        <p>This permanently removes the project, its work items, notes and sprints. This cannot be undone.</p>
        {deleting ? (
          <div className="project-delete-confirm">
            <p><strong>Are you sure you want to delete this project?</strong> Type “{project.name}”, then hold the button for 2 seconds.</p>
            <input name="confirm" autoComplete="off" aria-label="Type the project name to confirm" placeholder={project.name} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
            <div className="project-danger-actions">
              <HoldButton disabled={confirmText !== project.name} onConfirm={() => { const r = result(deleteProject(projectId)); if (r.ok) { onClose(); navigate("/projects"); } }}>Hold to delete project</HoldButton>
              <button type="button" className="button secondary" onClick={() => { setDeleting(false); setConfirmText(""); }}>Keep project</button>
            </div>
          </div>
        ) : (
          <div><button type="button" className="button danger" onClick={() => setDeleting(true)}>Delete project…</button></div>
        )}
      </section>
    </div>
  );

  const panel = tab === "general" ? generalPanel : tab === "team" ? teamPanel : dangerPanel;
  const canSave = owner && tab === "general";

  return (
    <>
    <Modal title="Project settings" onClose={onClose} onBeforeClose={() => { if (!dirtyRef.current) return true; setPending({ type: "close" }); return false; }} fixed>
      <div className="project-settings-shell">
        <nav className="project-settings-nav" aria-label="Project settings">
          <div className="project-settings-nav-head">
            <ProjectMark project={{ ...project, ...draft }} />
            <div><strong>{draft.name || project.name}</strong><small>{owner ? "Owner" : "Member"}</small></div>
          </div>
          <div role="tablist" aria-label="Project settings" onKeyDown={onTabKey}>
            {tabs.map(([k, label, glyph]) => (
              <button
                key={k}
                type="button"
                role="tab"
                id={`${uid}-${k}`}
                className={k === "danger" ? "is-danger" : undefined}
                aria-controls={`${uid}-panel`}
                aria-selected={k === tab}
                tabIndex={k === tab ? 0 : -1}
                onClick={() => requestTab(k)}
              >
                <Icon name={glyph} />
                <span>{label}</span>
                {k === "team" && <span className="project-settings-nav-count">{members.length}</span>}
              </button>
            ))}
          </div>
        </nav>
        <div className="project-settings-main">
          <div className="project-settings-scroll" role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${tab}`}>
            {panel}
          </div>
          <footer className="project-settings-footer">
            <>
                <p id="project-settings-error" role="alert">{error}</p>
                <div className="project-settings-footer-actions">
                  <button type="button" className="button secondary" onClick={requestClose}>{canSave ? "Cancel" : "Close"}</button>
                  {canSave && <button type="button" className="button primary" onClick={saveDetails}>Save changes</button>}
                </div>
            </>
          </footer>
        </div>
      </div>
    </Modal>
    {pending && <UnsavedPopup pending={pending} onKeep={() => setPending(null)} onDiscard={discardAndContinue} onSave={saveAndContinue} />}
    </>
  );
}
