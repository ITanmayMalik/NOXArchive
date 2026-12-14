import { Link } from "react-router-dom";
import { projectStatuses, statusOf, baseStatus, isCustomised } from "../../../../dist/features/workflow.js";
import { statuses, totals } from "../../../../dist/store.js";
import { useProjectContext } from "./context.js";
import SprintChart from "../../components/project/SprintChart.jsx";

/** Legacy reports(). */
export default function Reports() {
  const { project, workspace, base } = useProjectContext();
  const tasks = workspace.tasks.filter((t) => t.project === project.id), points = totals(tasks), sprints = (workspace.sprints || []).filter((s) => s.project === project.id);
  return (
    <>
      <div className="project-section-heading"><div><h2>Reports</h2><p>Current estimates across this project's work.</p></div><span className="pill">Story points</span></div>
      <div className="project-report-metrics">{[["Completed", points.done], ["Remaining", points.remaining], ["Total scope", points.total]].map(([t, v]) => <section key={t} className="project-workspace-panel"><h3>{t}</h3><strong>{v}</strong><span>story points</span></section>)}</div>
      <section className="sprint-reports" aria-label="Sprint burndowns"><header><h2>Sprint burndown</h2><p>Remaining and completed story points for every sprint.</p></header>
        {sprints.length ? <div className="sprint-report-grid">{sprints.map((s) => <SprintChart key={s.id} workspace={workspace} sprint={s} />)}</div> : <p className="empty-small">No sprints yet. <Link to={`${base}/backlog`}>Create a sprint in a project backlog</Link> to track its effort.</p>}</section>
      <section className="project-workspace-panel"><header><h2>Effort by status</h2></header>{projectStatuses(project).map((s) => <div key={s.id} className="project-status-row"><span className={`jira-status jira-status-${statuses.indexOf(baseStatus(s))}`} data-color={isCustomised(project) ? s.color : undefined}>{s.name}</span><strong>{totals(tasks.filter((t) => statusOf(project, t).id === s.id)).total} pts</strong></div>)}
        <p className="project-report-note">These are current saved estimates. Sprint charts above use dated saved effort; earlier unrecorded history is not reconstructed.</p></section>
    </>
  );
}
