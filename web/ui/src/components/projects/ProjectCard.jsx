import { icon } from "../../../../dist/icons.js";
import { initials, totals } from "../../../../dist/store.js";
import { projectIcon } from "../../../../dist/features/project-create-data.js";
import { markupNodes } from "./markup.js";

/** Legacy project card (overview.js projectCard), same markup and classes.
 * @param {object} props Project, its tasks, starred flag and handlers.
 * @returns {JSX.Element} Card shell. */
export default function ProjectCard({ project, tasks, starred, onOpen, onToggleStar }) {
  const t = totals(tasks);
  const open = tasks.filter((task) => task.status !== "Done").length;
  return (
    <div className="project-card-shell">
      <button className="project-card" data-import-project={project.id} data-action="open-project" data-id={project.id} onClick={() => onOpen(project)}>
        <div className="project-card-top">
          {markupNodes(projectIcon(project))}
          <span className="pill">{open} open</span>
        </div>
        <h3>{project.name}</h3>
        <p>{project.description}</p>
        <progress className="project-progress" max="100" value={t.percent} aria-label={`${project.name} progress`}></progress>
        <div className="project-card-bottom">
          <span className="avatar-stack">
            {(project.members ?? []).slice(0, 3).map((member, index) => (
              <span key={index} className={`avatar tiny ${["mine", "peach", "blue"][index]}`}>{initials(member)}</span>
            ))}
          </span>
          <span>{t.percent}% complete</span>
        </div>
      </button>
      <button
        className="item-star project-card-star"
        data-action="toggle-star"
        data-kind="project"
        data-id={project.id}
        aria-label={`${starred ? "Unstar" : "Star"} ${project.name}`}
        aria-pressed={starred}
        title="Star project"
        onClick={() => onToggleStar(project)}
      >
        {markupNodes(icon("star"))}
      </button>
    </div>
  );
}
