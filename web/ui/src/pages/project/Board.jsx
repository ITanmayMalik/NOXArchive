import { useEffect, useMemo, useState } from "react";
import { useProjectContext } from "./context.js";
import { update } from "../../core/workspace.js";
import { useSelection, filterTasks } from "./WorkShared.jsx";
import { moveStatus } from "./actions.js";
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { Board as BoardView, BulkBar, WorkSearch } from "../../components/project/work.jsx";
import { Icon } from "../../components/project/legacy.jsx";

/** Whole-project board: the legacy work.js board() with the shared search and bulk bar. */
export default function Board() {
  const { project, workspace, announce, openStatuses, openRules, openTask } = useProjectContext();
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!workspace.onboarding?.steps?.board) {
      update((d) => { d.onboarding ||= {}; d.onboarding.steps ||= {}; d.onboarding.steps.board = true; });
    }
  }, [workspace.onboarding?.steps?.board]);
  const tasks = useMemo(() => filterTasks(workspace.tasks.filter((t) => t.project === project.id), query), [workspace.tasks, project.id, query]);
  const sel = useSelection(tasks);
  const manage = canManageLocalProject(project);
  return (
    <>
      <div className="project-backlog-toolbar"><WorkSearch value={query} onChange={setQuery} />
        <BulkBar tasks={sel.open} selected={sel.selected} workspace={workspace} onToggleAll={sel.onToggleAll} onClear={sel.clear} onApply={sel.apply} />
        <div className="project-heading-actions">{manage ? <><button type="button" className="button secondary" onClick={openStatuses}>Statuses</button><button type="button" className="button secondary" onClick={openRules}>Rules</button></> : null}<button className="button primary" onClick={() => openTask(null)}><Icon name="plus" /> Create work item</button></div></div>
      <BoardView project={project} tasks={tasks} workspace={workspace} selected={sel.selected} onSelect={sel.onSelect} onEdit={openTask} onMove={(id, s, b) => announce(moveStatus(id, s, b), "Moved.")} onCreate={(status) => openTask(null, { status })} />
    </>
  );
}
