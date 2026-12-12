import { number, shortUnit } from "../../pages/insights/model.js";

/** One project's status split drawn on the shared horizontal scale. */
function ProjectBar({ project, maximum, unit }) {
  let offset = 0;
  const label = `${project.name}: ${project.groups.map((g) => `${g.label} ${number(g.value)} ${unit}`).join(", ")}`;
  return (
    <svg className="insights-project-bar" viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label={label}>
      <rect className="insights-bar-backdrop" width="100" height="14"></rect>
      {project.groups
        .filter((group) => group.value > 0)
        .map((group) => {
          const width = maximum > 0 ? (group.value / maximum) * 100 : 0;
          const x = offset;
          offset += width;
          return <rect key={group.index} className={`insights-bar-segment insights-color-${group.index}`} x={x} y="0" width={width} height="14"></rect>;
        })}
    </svg>
  );
}

/** Progress by project on a common scale, with a data table alternative. */
export default function ProjectChart({ data }) {
  const max = Math.max(0, ...data.projects.map((project) => project.total));
  const unitShort = shortUnit(data.unit);
  if (!data.projects.length) {
    return (
      <div className="insights-chart-empty">
        <strong>No projects in this scope</strong>
        <p>Create a project to organize your work.</p>
      </div>
    );
  }

  return (
    <>
      <div className="insights-project-graph">
        {data.projects.map((project, index) => (
          <div className="insights-project-row" key={project.id || `unavailable-${index}`}>
            <div className="insights-project-label">
              <strong>{project.name}</strong>
              <span>
                {number(project.done)} / {number(project.total)} {unitShort} done
              </span>
            </div>
            <ProjectBar project={project} maximum={max} unit={data.unit} />
          </div>
        ))}
      </div>
      <div className="insights-inline-legend">
        {data.groups.map((group) => (
          <span key={group.index}>
            <i className={`insights-swatch insights-color-${group.index}`} aria-hidden="true"></i>
            {group.label}
          </span>
        ))}
      </div>
      {max === 0 && <p className="insights-muted">No {data.unit} recorded in this scope yet.</p>}
      <details className="insights-data-table">
        <summary>View project data</summary>
        <div className="insights-table-scroll">
          <table>
            <caption>Current {data.unit} by project and status</caption>
            <thead>
              <tr>
                <th scope="col">Project</th>
                {data.groups.map((group) => (
                  <th key={group.index} scope="col">{group.label}</th>
                ))}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.projects.map((project, index) => (
                <tr key={project.id || `unavailable-${index}`}>
                  <th scope="row">{project.name}</th>
                  {data.groups.map((group) => (
                    <td key={group.index}>{number(project.groups.find((item) => item.index === group.index)?.value || 0)}</td>
                  ))}
                  <td>{number(project.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
