import { fresh } from "../core/fresh-chunk.js";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import "../styles/project.css";
import { useWorkspace } from "../core/workspace.js";
import { ProjectContext } from "./project/context.js";
import { memberCount } from "./project/members.js";
import * as act from "./project/actions.js";
import Summary from "./project/Summary.jsx";
import Backlog from "./project/Backlog.jsx";
import Sprint from "./project/Sprint.jsx";
import Board from "./project/Board.jsx";
import Timeline from "./project/Timeline.jsx";
import Calendar from "./project/Calendar.jsx";
import Docs from "./project/Docs.jsx";
import Vault from "./project/Vault.jsx";
import Reports from "./project/Reports.jsx";
import { Breadcrumbs, Icon, ProjectMark } from "../components/project/legacy.jsx";
import { TaskDialog, SprintDialog, CompleteSprintDialog, LinkDialog, EpicDialog, TypesDialog, FieldsDialog, StatusesDialog, RulesDialog } from "../components/project/dialogs.jsx";
import SettingsDialog from "../components/project/SettingsDialog.jsx";

const Development = lazy(fresh(() => import("./project/Development.jsx")));
const VIEWS = [["summary", "Summary"], ["backlog", "Backlog"], ["sprint", "Sprint"], ["board", "Board"], ["timeline", "Timeline"], ["calendar", "Calendar"], ["docs", "Docs"], ["vault", "Vault"], ["development", "Development"], ["reports", "Reports"]];
const PANELS = { summary: Summary, backlog: Backlog, sprint: Sprint, board: Board, timeline: Timeline, calendar: Calendar, docs: Docs, vault: Vault, reports: Reports };

/** Project workspace at /project/:id/*. Renders the legacy markup; owns popups and the toast. */
export default function Project() {
  const { id, "*": splat = "" } = useParams();
  const navigate = useNavigate();
  const [view, sub] = splat.split("/");
  const project = useWorkspace((s) => s.projects.find((p) => p.id === id));
  const workspace = useWorkspace();
  const [dialog, setDialog] = useState(null), [sprintId, setSprintId] = useState("");
  const counter = useRef(0), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = useCallback((text) => {
    const el = document.getElementById("toast"); if (!el) return;
    const span = document.createElement("span"); span.textContent = text; el.replaceChildren(span); el.classList.add("visible");
    clearTimeout(timer.current); timer.current = setTimeout(() => el.classList.remove("visible"), 3000);
  }, []);
  const announce = useCallback((result, ok = "") => { if (!result.ok) say(result.message); else if (ok) say(ok); }, [say]);
  const base = `/project/${encodeURIComponent(id)}`;
  const open = (next) => setDialog({ ...next, n: ++counter.current }), close = () => setDialog(null);
  const ctx = useMemo(() => project && ({
    project, workspace, announce, base, sprintId, setSprintId,
    openTask: (task, extra = {}) => open({ kind: "task", task, ...extra }),
    openSubtask: (story) => open({ kind: "task", task: null, parent: story, sprintId: story.sprintId || "" }),
    openCreateSprint: () => open({ kind: "sprint" }), openCompleteSprint: (sprint) => open({ kind: "complete", sprint }),
    openLink: () => open({ kind: "link" }), openEpic: (epic) => open({ kind: "epic", epic }), openTypes: () => open({ kind: "types" }), openFields: () => open({ kind: "fields" }), openStatuses: () => open({ kind: "statuses" }), openRules: () => open({ kind: "rules" }),
  }), [project, workspace, announce, base, sprintId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return <div className="empty-state"><h1>Project not found</h1><Link to="/projects">Back to projects</Link></div>;
  if (!VIEWS.some(([k]) => k === view)) return <Navigate to={`${base}/summary`} replace />;
  const starred = (workspace.starred || []).some((s) => s.kind === "project" && s.id === project.id), label = VIEWS.find(([k]) => k === view)[1];
  const Panel = PANELS[view], t = dialog?.kind === "task" ? dialog : null;
  const onTabKey = (e) => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key], edge = { Home: 0, End: VIEWS.length - 1 }[e.key]; if (!s && edge === undefined) return; e.preventDefault(); const i = VIEWS.findIndex(([k]) => k === view), n = VIEWS[edge ?? (i + s + VIEWS.length) % VIEWS.length][0]; navigate(`${base}/${n}`); requestAnimationFrame(() => document.querySelector(`[data-project-tab="${n}"]`)?.focus()); };
  const sprintsCount = (workspace.sprints || []).filter((s) => s.project === project.id).length;
  const epicMsg = (r) => (r.ok ? (close(), "") : r.message);

  return (
    <ProjectContext.Provider value={ctx}>
      <section className="project-workspace" data-project-view={view}>
        <p id="task-drag-help" className="sr-only">Drag work items to reorder or change status. Use Alt and arrow keys while focused, or use the row status dropdown.</p>
        <header className="project-workspace-header">
          <Breadcrumbs className="jira-breadcrumb" items={[{ label: "Projects", to: "/projects" }, { label: project.name, to: view === "summary" ? null : `${base}/summary` }, ...(view === "summary" ? [] : [{ label }])]} />
          <div className="project-title-row"><ProjectMark project={project} /><h1>{project.name}</h1>
            <button className="project-star" aria-pressed={starred} aria-label={`${starred ? "Unstar" : "Star"} ${project.name}`} title={starred ? "Remove from starred" : "Add to starred"} onClick={() => act.toggleStar("project", project.id)}>{starred ? "★" : "☆"}</button>
            <button className="button secondary project-team-button" onClick={() => open({ kind: "settings", tab: "team" })}><Icon name="chats" /> Team <span data-testid="team-count">{memberCount(project)}</span></button>
            <button className="button secondary project-settings-button" aria-label="Project settings" onClick={() => open({ kind: "settings", tab: "general" })}><span aria-hidden="true">⚙</span><span className="project-settings-label"> Settings</span></button></div>
        </header>
        <nav className="project-workspace-tabs" aria-label="Project sections" role="tablist" onKeyDown={onTabKey}>
          {VIEWS.map(([k, l]) => <Link key={k} to={`${base}/${k}`} role="tab" data-project-tab={k} aria-selected={view === k} tabIndex={view === k ? 0 : -1} {...(view === k ? { className: "selected", "aria-current": "page" } : {})}>{l}</Link>)}
        </nav>
        <div className="project-workspace-content" role="tabpanel">
          <Suspense fallback={<p role="status">Loading…</p>}>{view === "development" ? <Development sub={sub} /> : <Panel />}</Suspense>
        </div>
      </section>

      {t && <TaskDialog key={t.n} workspace={workspace} project={project} task={t.task} status={t.status} parent={t.parent} sprintId={t.sprintId || ""} canDelete={act.canDeleteIn(project)} onClose={close}
        onSave={(pid, values) => { const r = act.saveTask(pid, { ...values, due: values.due || t.due || "" }); if (!r.ok) return r.message; close(); say(t.task ? "Work item saved." : "Work item created."); return ""; }}
        onDelete={(task) => { const r = act.deleteTask(task.id); if (r.ok) { close(); say(`Deleted ${task.key}: ${task.title}.`); } else say(r.message); }} />}
      {dialog?.kind === "settings" && <SettingsDialog key={dialog.n} projectId={project.id} initialTab={dialog.tab} onClose={close} onSaved={() => say("Project settings saved.")} />}
      {dialog?.kind === "sprint" && <SprintDialog key={dialog.n} count={sprintsCount} onClose={close} onCreate={(f) => { const r = act.makeSprint(project.id, f); if (!r.ok) return r.message; setSprintId(r.value); close(); say("Sprint created. Assign work from Backlog."); return ""; }} />}
      {dialog?.kind === "complete" && <CompleteSprintDialog key={dialog.n} remaining={workspace.tasks.filter((x) => x.sprintId === dialog.sprint.id && x.status !== "Done").length} onClose={close} onConfirm={() => { const r = act.sprintTransition(dialog.sprint.id, "complete"); if (!r.ok) return r.message; close(); say(`Completed “${dialog.sprint.title}”. Unfinished work returned to Backlog.`); return ""; }} />}
      {dialog?.kind === "link" && <LinkDialog key={dialog.n} onClose={close} onAdd={(title, url) => { const r = act.addLink(project.id, title, url); if (!r.ok) return r.message; close(); say("Development link added."); return ""; }} />}
      {dialog?.kind === "epic" && <EpicDialog key={dialog.n} project={project} epic={dialog.epic} onClose={close} onSave={(f) => epicMsg(dialog.epic ? act.renameEpic(project.id, dialog.epic.id, f) : act.newEpic(project.id, f))} onDelete={() => epicMsg(act.removeEpic(project.id, dialog.epic.id))} />}
      {dialog?.kind === "fields" && <FieldsDialog key={dialog.n} project={project} onClose={close} onAdd={(values) => { const r = act.newField(project.id, values); return r.ok ? "" : r.message; }} onRemove={(id) => { const r = act.dropField(project.id, id); return r.ok ? "" : r.message; }} />}
      {dialog?.kind === "statuses" && <StatusesDialog key={dialog.n} project={project} tasks={workspace.tasks.filter((x) => x.project === project.id)} onClose={close}
        onAdd={(v) => act.newStatus(project.id, v).message} onEdit={(id, c) => act.editStatus(project.id, id, c).message} onShift={(id, step) => act.shiftStatus(project.id, id, step).message} onRemove={(id, to) => act.dropStatus(project.id, id, to).message} />}
      {dialog?.kind === "rules" && <RulesDialog key={dialog.n} workspace={workspace} project={project} onClose={close} onSave={(rules) => { const r = act.setRules(project.id, rules); return r.ok ? "" : r.message; }} />}
      {dialog?.kind === "types" && <TypesDialog key={dialog.n} project={project} onClose={close} onAdd={(n) => { const r = act.newType(project.id, n); return r.ok ? "" : r.message; }} onRemove={(n) => { const r = act.dropType(project.id, n); return r.ok ? "" : r.message; }} />}
    </ProjectContext.Provider>
  );
}
