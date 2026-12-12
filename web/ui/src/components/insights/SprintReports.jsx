import { sprintBurndown } from "../../pages/insights/model.js";
import SprintBurndown from "./SprintBurndown.jsx";

/** Burndown cards for every stored sprint in the project scope, including planned and completed ones. */
export default function SprintReports({ state, project = "" }) {
  const sprints = (state.sprints || []).filter((sprint) => !project || sprint.project === project);
  let tables = 0;
  return (
    <section className="sprint-reports" aria-label="Sprint burndowns">
      <header>
        <h2>Sprint burndown</h2>
        <p>Remaining and completed story points for every sprint.</p>
      </header>
      {sprints.length ? (
        <div className="sprint-report-grid">
          {sprints.map((sprint) => {
            const model = sprintBurndown(state, sprint);
            const tableNumber = model.actual.length ? ++tables : 0;
            return <SprintBurndown key={sprint.id} sprint={sprint} model={model} tableNumber={tableNumber} />;
          })}
        </div>
      ) : (
        <p className="empty-small">
          No sprints yet. <a href={project ? `#/project/${encodeURIComponent(project)}/backlog` : "#/projects"}>Create a sprint in a project backlog</a> to track its effort.
        </p>
      )}
    </section>
  );
}
