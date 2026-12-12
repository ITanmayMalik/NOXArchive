import { useMemo, useState } from "react";
import { isClosedSprintTask } from "../../../../dist/features/project-management.js";
import { bulkApply } from "./actions.js";
import { useProjectContext } from "./context.js";

/** Selection + bulk-apply state for a list of visible tasks. Ids no longer visible are ignored. */
export function useSelection(tasks) {
  const { project, workspace, announce } = useProjectContext();
  const [ids, setIds] = useState([]);
  const open = useMemo(() => tasks.filter((t) => !isClosedSprintTask(workspace, t)), [tasks, workspace]);
  const selected = useMemo(() => new Set(ids.filter((id) => open.some((t) => t.id === id))), [ids, open]);
  return {
    open, selected,
    onSelect: (id, on) => setIds((cur) => (on ? [...new Set([...cur, id])] : cur.filter((x) => x !== id))),
    onToggleAll: (on) => setIds(on ? open.map((t) => t.id) : []),
    clear: () => setIds([]),
    apply: (action, value, chosen) => { const r = bulkApply(chosen, action, value, project.id); announce(r, r.value === false || r.value === 0 ? "Selected tasks already have that value." : `${chosen.length} ${chosen.length === 1 ? "task" : "tasks"} updated.`); if (r.ok) setIds([]); },
  };
}
export const filterTasks = (tasks, query) => { const q = query.trim().toLowerCase(); return q ? tasks.filter((t) => `${t.title} ${t.key || ""}`.toLowerCase().includes(q)) : tasks; };
export const nextSort = (sort, column) => ({ column, direction: sort.column === column && sort.direction === "asc" ? "desc" : "asc" });
export const useQuery = () => useState("");
