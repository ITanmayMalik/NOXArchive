import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { projectFields } from "../../../../dist/features/custom-fields.js";
import { Link } from "react-router-dom";
import { projectStatuses, statusOf, baseStatus, isCustomised } from "../../../../dist/features/workflow.js";
import { statuses, totals } from "../../../../dist/store.js";
import { epicProgress, projectWorkTypes } from "../../../../dist/features/work-classification.js";
import { memberCount } from "./members.js";
import { useProjectContext } from "./context.js";
import { Icon } from "../../components/project/legacy.jsx";

/** Legacy summary(): overview, effort, work by status, epics & types, resources. */
export default function Summary() {
  const { project, workspace, openEpic, openTypes, openFields, openStatuses, base } = useProjectContext();
  const tasks = workspace.tasks.filter((t) => t.project === project.id), notes = workspace.notes.filter((n) => n.project === project.id), sprints = (workspace.sprints || []).filter((s) => s.project === project.id), points = totals(tasks);
  return (
    <div className="project-summary-grid">
      <section className="project-workspace-panel"><header><h2>Overview</h2><span>Current workspace</span></header><p>{project.description || "Keep your team's work and documents together."}</p>
        <div className="project-summary-stats"><div><strong>{tasks.length}</strong><span>{tasks.length === 1 ? "Work item" : "Work items"}</span></div><div><strong>{notes.length}</strong><span>{notes.length === 1 ? "Document" : "Documents"}</span></div><div><strong>{memberCount(project)}</strong><span>{memberCount(project) === 1 ? "Team member" : "Team members"}</span></div></div></section>
      <section className="project-workspace-panel"><header><h2>Estimated effort</h2><span>Story points</span></header><strong className="project-summary-points">{points.done}<small> / {points.total} completed</small></strong>
        <progress max={points.total || 1} value={points.done} aria-label={`${points.done} of ${points.total} story points completed`}></progress><p>{points.remaining} story points remaining across unfinished work.</p></section>
      <section className="project-workspace-panel"><header><h2>Work by status</h2>{canManageLocalProject(project) ? <button type="button" className="button secondary" onClick={openStatuses}>Edit statuses</button> : null}</header>{projectStatuses(project).map((s) => <div key={s.id} className="project-status-row"><span className={`jira-status jira-status-${statuses.indexOf(baseStatus(s))}`} data-color={isCustomised(project) ? s.color : undefined}>{s.name}</span><strong>{tasks.filter((t) => statusOf(project, t).id === s.id).length}</strong></div>)}</section>
      <section className="project-workspace-panel project-classification"><header><h2>Epics &amp; types</h2><span>Group and classify work</span></header>
        <div className="classification-block"><div className="classification-head"><h3>Epics</h3><button type="button" className="button secondary" onClick={() => openEpic(null)}>New epic</button></div>
          {(project.epics || []).length ? <ul className="epic-list">{project.epics.map((e) => { const p = epicProgress(workspace, e, project.id), pct = p.points ? Math.round((p.donePoints / p.points) * 100) : p.count ? Math.round((p.done / p.count) * 100) : 0; return <li key={e.id} className={`epic-row epic-c-${e.color}`}><div><strong><i aria-hidden="true"></i>{e.name}</strong><span>{p.done}/{p.count} {p.count === 1 ? "work item" : "work items"} · {p.donePoints}/{p.points} pts</span></div><progress max="100" value={pct} aria-label={`${e.name} ${pct}% complete`}></progress><span className="epic-actions"><button type="button" className="text-link" onClick={() => openEpic(e)}>Edit</button></span></li>; })}</ul> : <p className="muted">Epics group related work, like a launch or a theme. They are not work items, so nothing needs to be linked to them.</p>}</div>
        {canManageLocalProject(project) ? <div className="classification-block"><div className="classification-head"><h3>Custom fields</h3><button type="button" className="button secondary" onClick={openFields}>Manage fields</button></div>
          <p className="muted">{projectFields(project).map((f) => f.name).join(", ") || "None yet."}</p></div> : null}
        <div className="classification-block"><div className="classification-head"><h3>Work item types</h3><button type="button" className="button secondary" onClick={openTypes}>Manage types</button></div><ul className="type-list">{projectWorkTypes(project).map((n) => <li key={n} className="type-chip">{n}</li>)}</ul></div></section>
      <section className="project-workspace-panel"><header><h2>Project resources</h2></header><div className="project-resource-links">
        <Link to={`${base}/docs`}><Icon name="note" /><span><strong>Documents</strong><small>{notes.length} saved {notes.length === 1 ? "document" : "documents"}</small></span></Link>
        <Link to={`${base}/backlog`}><Icon name="work" /><span><strong>Backlog</strong><small>{(() => { const n = tasks.filter((t) => t.status !== "Done").length; return `${n} unfinished ${n === 1 ? "work item" : "work items"}`; })()}</small></span></Link>
        <Link to={`${base}/sprint`}><Icon name="insights" /><span><strong>Sprints</strong><small>{sprints.length} {sprints.length === 1 ? "sprint" : "sprints"}</small></span></Link>
        <Link to={`/chats/${encodeURIComponent(project.id)}`}><Icon name="chats" /><span><strong>Project chat</strong><small>Open the team conversation</small></span></Link></div></section>
    </div>
  );
}
