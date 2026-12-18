import { useState } from "react";
import { useWorkspace } from "../core/workspace.js";
import { insightsData, number, percent, shortUnit } from "./insights/model.js";
import Donut from "../components/insights/Donut.jsx";
import ProjectChart from "../components/insights/ProjectChart.jsx";
import SprintReports from "../components/insights/SprintReports.jsx";
import InsightsIcon from "../components/insights/InsightsIcon.jsx";

/** Insights overview: current effort totals, status distribution, project progress and sprint burndowns. Markup mirrors the legacy template. */
export default function Insights() {
  const state = useWorkspace();
  const [projectFilter, setProjectFilter] = useState("");
  const [metric, setMetric] = useState("points");
  const data = insightsData(state, { projectFilter, metric });
  const unitShort = shortUnit(data.unit);

  const completion = [
    { label: "Completed", index: 3, value: data.done },
    { label: "Remaining", index: 0, value: data.remaining },
  ];
  const stats = [
    ["Total scope", data.total, `${data.count} ${data.count === 1 ? "work item" : "work items"}`],
    ["Completed", data.done, `${percent(data.done, data.total)} of current scope`],
    ["Remaining", data.remaining, "Across unfinished statuses"],
  ];

  return (
    <div className="insights-page">
      <header className="page-heading insights-heading">
        <div>
          <p className="eyebrow">Workspace overview</p>
          <h1>Insights</h1>
          <p>See where your team's effort stands.</p>
        </div>
        <div className="insights-controls">
          <label htmlFor="insights-project">
            Project
            <select id="insights-project" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
              <option value="">All projects</option>
              {(state.projects || []).map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </label>
          <label htmlFor="insights-metric">
            Measure
            <select id="insights-metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
              <option value="points">Story points</option>
              <option value="items">Work items</option>
            </select>
          </label>
        </div>
      </header>

      <div className="insights-snapshot-note">
        <InsightsIcon />
        <span>A current snapshot of your saved workspace. Estimates and status changes update these charts; sprint burndowns below use recorded story-point changes.</span>
      </div>

      <section className="insights-stat-grid" aria-label={`Current ${data.unit} totals`}>
        {stats.map(([label, value, detail]) => (
          <article key={label} className="insights-stat">
            <h2>{label}</h2>
            <strong>
              {number(value)} <small>{unitShort}</small>
            </strong>
            <p>{detail}</p>
          </article>
        ))}
      </section>

      <div className="insights-charts">
        <section className="insights-chart-card">
          <header>
            <h2>Completion</h2>
            <p>Completed effort and work still to do</p>
          </header>
          <Donut
            id="insights-completion"
            caption="Completed and remaining work"
            segments={completion}
            total={data.total}
            unit={data.unit}
            center={data.done}
            centerLabel={`${unitShort} done`}
          />
        </section>
        <section className="insights-chart-card">
          <header>
            <h2>Work by status</h2>
            <p>How current scope is distributed</p>
          </header>
          <Donut
            id="insights-status"
            caption="Work by status"
            segments={data.groups}
            total={data.total}
            unit={data.unit}
            center={data.total}
            centerLabel={`${unitShort} total`}
          />
        </section>
      </div>

      <section className="insights-chart-card insights-project-card">
        <header>
          <h2>Progress by project</h2>
          <p>Current {data.unit} on a shared scale</p>
        </header>
        <ProjectChart data={data} />
      </section>

      <p className="insights-footnote">
        {metric === "points"
          ? `${data.estimatedCount} of ${data.count} ${data.count === 1 ? "work item has" : "work items have"} positive story point estimates. Unestimated work contributes 0 points.`
          : "Each work item contributes one unit, regardless of its estimate."}{" "}
        These distribution charts show current saved values.
      </p>

      <SprintReports state={state} project={projectFilter} />
    </div>
  );
}
