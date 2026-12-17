import { useMemo, useState } from "react";
import { useProjectContext } from "./context.js";
import { useSelection, filterTasks } from "./WorkShared.jsx";
import { moveStatus, setWipLimit } from "./actions.js";
import { assigneesOf, priorityOf, PRIORITIES } from "../../../../dist/features/task-details.js";
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { Board as BoardView, BulkBar, WorkSearch } from "../../components/project/work.jsx";
import { Icon } from "../../components/project/legacy.jsx";

/** Whole-project board: the legacy work.js board() with the shared search and bulk bar. */
export default function Board() {
  const { project, workspace, announce, openStatuses, openRules, openTask } = useProjectContext();
  const [query, setQuery] = useState("");
  const tasks = useMemo(() => filterTasks(workspace.tasks.filter((t) => t.project === project.id), query), [workspace.tasks, project.id, query]);
  const sel = useSelection(tasks);
  const [group, setGroup] = useState("none");
  // Each row is a heading and the work under it; with no grouping there is one row without a heading.
  const rows = group === "assignee" ? [...new Set(tasks.flatMap((t) => assigneesOf(t).length ? assigneesOf(t) : ["Unassigned"]))].sort().map((n) => [n, tasks.filter((t) => (assigneesOf(t).length ? assigneesOf(t) : ["Unassigned"]).includes(n))])
    : group === "priority" ? [...PRIORITIES].reverse().map((p) => [p, tasks.filter((t) => priorityOf(t) === p)]).filter(([, list]) => list.length)
    : group === "epic" ? [...(project.epics || []).map((e) => [e.name, tasks.filter((t) => t.epic === e.id)]), ["No epic", tasks.filter((t) => !t.epic)]].filter(([, list]) => list.length)
    : [["", tasks]];
  const manage = canManageLocalProject(project);
  return (
    <>
      <div className="project-backlog-toolbar"><WorkSearch value={query} onChange={setQuery} />
        <BulkBar tasks={sel.open} selected={sel.selected} workspace={workspace} onToggleAll={sel.onToggleAll} onClear={sel.clear} onApply={sel.apply} />
        <label className="td-group-by"><span className="sr-only">Group rows by</span><select value={group} onChange={(e) => setGroup(e.target.value)}><option value="none">No grouping</option><option value="assignee">Group by person</option><option value="priority">Group by priority</option><option value="epic">Group by epic</option></select></label>
        {manage ? <div className="project-heading-actions"><button type="button" className="button secondary" onClick={openStatuses}>Statuses</button><button type="button" className="button secondary" onClick={openRules}>Rules</button></div> : null}
        <div className="project-heading-actions"><button className="button primary" onClick={() => openTask(null)}><Icon name="plus" /> Create work item</button></div></div>
      {rows.map(([title, list]) => <div key={title || "all"}>{title ? <h2 className="td-group">{title} <span className="muted">({list.length})</span></h2> : null}
        <BoardView project={project} tasks={list} workspace={workspace} selected={sel.selected} onSelect={sel.onSelect} onEdit={openTask} onMove={(id, s, b) => announce(moveStatus(id, s, b), "Moved.")} onLimit={manage && !title ? (status, limit) => announce(setWipLimit(project.id, status, limit), "Limit saved.") : undefined} onCreate={(status) => openTask(null, { status })} /></div>)}
    </>
  );
}
