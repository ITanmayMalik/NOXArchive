import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { totals } from "../../../../dist/store.js";
import { selectedProjectSprint } from "../../../../dist/features/work-selection.js";
import { useProjectContext } from "./context.js";
import { useSelection, filterTasks } from "./WorkShared.jsx";
import { moveStatus, sprintTransition } from "./actions.js";
import { Board, BulkBar, WorkSearch } from "../../components/project/work.jsx";
import SprintChart from "../../components/project/SprintChart.jsx";
import { Icon } from "../../components/project/legacy.jsx";

/** Legacy sprintBoard(). */
export default function Sprint() {
  const { project, workspace, announce, openTask, openCreateSprint, openCompleteSprint, base, sprintId, setSprintId } = useProjectContext();
  const [query, setQuery] = useState("");
  const sprints = useMemo(() => (workspace.sprints || []).filter((s) => s.project === project.id), [workspace.sprints, project.id]);
  const sprint = selectedProjectSprint(workspace, { projectFilter: project.id, sprintId });
  const tasks = useMemo(() => filterTasks(workspace.tasks.filter((t) => sprint && t.project === project.id && t.sprintId === sprint.id), query), [workspace.tasks, project.id, sprint, query]);
  const sel = useSelection(tasks);
  if (!sprint) return (
    <section className="project-workspace-empty">
      <span><Icon name="work" /></span>
      <h2>Plan your first sprint</h2>
      <p>Sprints group backlog work into a focused 1–2 week iteration so you can track board progress and burndown charts.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "center" }}>
        <button type="button" className="button primary" onClick={openCreateSprint}>Create sprint</button>
        <Link className="button secondary" to={`${base}/backlog`}>Go to Backlog</Link>
      </div>
    </section>
  );
  return (
    <>
      <div className="project-section-heading"><div><h2>Sprint</h2><p>Work assigned to the selected sprint.</p></div>
        <label className="project-sprint-picker"><span className="sr-only">Select sprint</span><select id="project-sprint-filter" value={sprint.id} onChange={(e) => setSprintId(e.target.value)}>{sprints.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label></div>
      <div className="project-sprint-banner"><div><strong>{sprint.title}</strong><p>{sprint.start} to {sprint.end} · {tasks.length} visible items · {totals(tasks).total} pts</p></div><span className="project-sprint-state">{sprint.status || "planned"}</span>
        {sprint.status === "active" ? <button className="button secondary" onClick={() => openCompleteSprint(sprint)}>Complete sprint</button> : sprint.status === "completed" ? null : <button className="button primary" onClick={() => announce(sprintTransition(sprint.id, "start"), "Sprint started.")}>Start sprint</button>}</div>
      <WorkSearch value={query} onChange={setQuery} />
      <BulkBar tasks={sel.open} selected={sel.selected} workspace={workspace} onToggleAll={sel.onToggleAll} onClear={sel.clear} onApply={sel.apply} />
      <Board project={project} tasks={tasks} workspace={workspace} selected={sel.selected} onSelect={sel.onSelect} onEdit={openTask} readOnlySprint={sprint.status === "completed"} onMove={(id, s, b) => announce(moveStatus(id, s, b), "Moved.")} onCreate={(status) => openTask(null, { status, sprintId: sprint.id })} />
      <SprintChart workspace={workspace} sprint={sprint} />
    </>
  );
}
