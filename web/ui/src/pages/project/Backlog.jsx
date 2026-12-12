import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { totals } from "../../../../dist/store.js";
import { useProjectContext } from "./context.js";
import { useSelection, filterTasks, nextSort } from "./WorkShared.jsx";
import { moveSprint, moveStatus, setAssignee, setPoints } from "./actions.js";
import { IssueTable, BulkBar, WorkSearch } from "../../components/project/work.jsx";
import { Icon } from "../../components/project/legacy.jsx";
import { draggedTask, dropBefore } from "../../components/project/dnd.js";

/** Legacy projectBacklog(): search, bulk bar, and every sprint plus Backlog as drop destinations. */
export default function Backlog() {
  const { project, workspace, announce, openTask, openSubtask, openCreateSprint, base, setSprintId } = useProjectContext();
  const [query, setQuery] = useState(""), [sort, setSort] = useState({}), [over, setOver] = useState(null);
  const sprints = useMemo(() => (workspace.sprints || []).filter((s) => s.project === project.id), [workspace.sprints, project.id]);
  const tasks = useMemo(() => filterTasks(workspace.tasks.filter((t) => t.project === project.id), query), [workspace.tasks, project.id, query]);
  const sel = useSelection(tasks), known = new Set(sprints.map((s) => s.id));
  const groups = [
    ...sprints.filter((s) => s.status !== "completed").map((s) => ({ key: s.id, sprint: s, title: s.title, items: tasks.filter((t) => t.sprintId === s.id) })),
    { key: "", sprint: null, title: "Backlog", items: tasks.filter((t) => !t.sprintId || !known.has(t.sprintId)) },
    ...sprints.filter((s) => s.status === "completed").map((s) => ({ key: s.id, sprint: s, title: s.title, items: tasks.filter((t) => t.sprintId === s.id) })),
  ];
  const drop = (e, g) => { e.preventDefault(); setOver(null); const id = draggedTask(); if (!id) return; const r = moveSprint(id, g.key, project.id, dropBefore(e)); announce(r, r.value ? `Moved to ${g.title}.` : ""); };
  return (
    <>
      <div className="project-backlog-toolbar"><WorkSearch value={query} onChange={setQuery} />
        <BulkBar tasks={sel.open} selected={sel.selected} workspace={workspace} onToggleAll={sel.onToggleAll} onClear={sel.clear} onApply={sel.apply} />
        <div className="project-heading-actions"><button className="button secondary" onClick={openCreateSprint}>Create sprint</button><button className="button primary" onClick={() => openTask(null)}><Icon name="plus" /> Create work item</button></div></div>
      <p className="sr-only">Drag work between Backlog and an open sprint. Status and story points stay the same. You can also use each row's Sprint menu.</p>
      <div className="project-planning-groups">
        {groups.map((g) => {
          const done = g.sprint?.status === "completed";
          return (
            <section key={g.key || "backlog"} className={`project-planning-group${over === g.key && !done ? " drop-target" : ""}`} aria-label={g.title} {...(done ? { "data-sprint-readonly": "true" } : { "data-drop-sprint": g.key, "data-drop-project": project.id })}
              onDragOver={(e) => { if (done || !draggedTask()) return; e.preventDefault(); setOver(g.key); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }} onDrop={(e) => !done && drop(e, g)}>
              <header><div><h3>{g.title}</h3><p>{g.items.length} work items · {totals(g.items).total} story points{g.sprint ? ` · ${g.sprint.status} · ${g.sprint.start} – ${g.sprint.end}` : ""}</p></div>
                {g.sprint ? <Link className="button secondary" to={`${base}/sprint`} onClick={() => setSprintId(g.sprint.id)}>Open sprint</Link> : null}</header>
              {g.items.length ? <IssueTable tasks={g.items} workspace={workspace} selected={sel.selected} onSelect={sel.onSelect} sort={sort} onSort={(c) => setSort(nextSort(sort, c))} readOnlySprint={done} sprintColumn
                onEdit={openTask} onAddSubtask={openSubtask} onStatus={(id, s) => announce(moveStatus(id, s, null), "Status updated.")} onAssign={(id, n) => announce(setAssignee(id, n), "Assignee updated.")} onPoints={(id, v) => announce(setPoints(id, v), "Points updated.")} />
                : <p className="planning-drop-hint">{done ? "No matching completed work." : `Drop work here${g.sprint ? " to add it to this sprint" : " to return it to Backlog"}.`}</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
