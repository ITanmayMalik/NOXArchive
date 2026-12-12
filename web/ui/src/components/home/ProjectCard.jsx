import { useNavigate } from "react-router-dom";
import { totals, initials } from "../../../../dist/store.js";
import { update, getWorkspace } from "../../core/workspace.js";
import { toggledShortcutRecords } from "../../../../dist/features/workspace-shortcuts.js";
import ProjectMark from "./ProjectMark.jsx";
import HomeIcon from "./HomeIcon.jsx";

/** Toggles a project in the starred list, persisting through the shared workspace store. */
export function toggleProjectStar(projectId) {
  const next = toggledShortcutRecords(getWorkspace(), "project", projectId);
  if (next) update((draft) => { draft.starred = next.records; });
}

/** Legacy projectCard(): open button plus a sibling star button. */
export default function ProjectCard({ project, state }) {
  const navigate = useNavigate();
  const tasks = state.tasks.filter((task) => task.project === project.id);
  const progress = totals(tasks);
  const open = tasks.filter((task) => task.status !== "Done").length;
  const starred = !!state.starred?.some((item) => item.kind === "project" && item.id === project.id);
  return (
    <div className="project-card-shell">
      <button className="project-card" data-import-project={project.id} data-action="open-project" data-id={project.id} onClick={() => navigate(`/project/${encodeURIComponent(project.id)}`)}>
        <div className="project-card-top">
          <ProjectMark project={project} />
          <span className="pill">{open} open</span>
        </div>
        <h3>{project.name}</h3>
        <p>{project.description}</p>
        <progress className="project-progress" max="100" value={progress.percent} aria-label={`${project.name} progress`}></progress>
        <div className="project-card-bottom">
          <span className="avatar-stack">
            {project.members.slice(0, 3).map((member, index) => (
              <span key={`${member}-${index}`} className={`avatar tiny ${["mine", "peach", "blue"][index]}`}>{initials(member)}</span>
            ))}
          </span>
          <span>{progress.percent}% complete</span>
        </div>
      </button>
      <button
        className="item-star project-card-star"
        data-action="toggle-star"
        data-kind="project"
        data-id={project.id}
        onClick={() => toggleProjectStar(project.id)}
        aria-label={`${starred ? "Unstar" : "Star"} ${project.name}`}
        aria-pressed={starred}
        title="Star project"
      >
        <HomeIcon name="star" />
      </button>
    </div>
  );
}
