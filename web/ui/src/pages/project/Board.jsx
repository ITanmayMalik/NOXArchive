import { useMemo, useState } from "react";
import { useProjectContext } from "./context.js";
import { useSelection, filterTasks } from "./WorkShared.jsx";
import { moveStatus } from "./actions.js";
import { Board as BoardView, BulkBar, WorkSearch } from "../../components/project/work.jsx";
import { Icon } from "../../components/project/legacy.jsx";

/** Whole-project board: the legacy work.js board() with the shared search and bulk bar. */
export default function Board() {
  const { project, workspace, announce, openTask } = useProjectContext();
  const [query, setQuery] = useState("");
  const tasks = useMemo(() => filterTasks(workspace.tasks.filter((t) => t.project === project.id), query), [workspace.tasks, project.id, query]);
  const sel = useSelection(tasks);
  return (
    <>
      <div className="project-backlog-toolbar"><WorkSearch value={query} onChange={setQuery} />
        <BulkBar tasks={sel.open} selected={sel.selected} workspace={workspace} onToggleAll={sel.onToggleAll} onClear={sel.clear} onApply={sel.apply} />
        <div className="project-heading-actions"><button className="button primary" onClick={() => openTask(null)}><Icon name="plus" /> Create work item</button></div></div>
      <BoardView tasks={tasks} workspace={workspace} selected={sel.selected} onSelect={sel.onSelect} onEdit={openTask} onMove={(id, s, b) => announce(moveStatus(id, s, b), "Moved.")} onCreate={(status) => openTask(null, { status })} />
    </>
  );
}
