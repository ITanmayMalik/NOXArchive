import { useNavigate } from "react-router-dom";
import { initials } from "../../../../dist/store.js";
import StatusSymbol from "./StatusSymbol.jsx";

/** Legacy taskRow(). Opens the item's project; the legacy issue dialog is not available in React yet. */
export default function TaskRow({ task, state }) {
  const navigate = useNavigate();
  const project = state.projects.find((item) => item.id === task.project);
  return (
    <button className="task-row" data-action="edit-task" data-id={task.id} onClick={() => navigate(`/project/${encodeURIComponent(task.project)}`)}>
      <StatusSymbol status={task.status} />
      <span className="task-title">
        {task.title}
        <small>{project?.name} · {task.type}</small>
      </span>
      <span className="pill subtle">{task.points} pts</span>
      <span className={`avatar tiny ${task.assignee === "You" ? "mine" : "peach"}`} title={task.assignee}>{initials(task.assignee || "")}</span>
    </button>
  );
}
