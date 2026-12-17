import { sprintBurndown } from "../../../../dist/features/sprint-history.js";

const date = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const num = (v) => Number(v.toFixed(1)).toString();
/** Legacy renderSprintChart() as JSX (same classes). */
export default function SprintChart({ workspace, sprint }) {
  const model = sprintBurndown(workspace, sprint), { effort, actual } = model, width = 640, height = 230, left = 48, right = 620, top = 18, bottom = 190;
  const x = (t) => left + ((t - model.axisStart) / (model.axisEnd - model.axisStart)) * (right - left), y = (v) => bottom - (v / model.maximum) * (bottom - top);
  let path = "";
  actual.forEach((p, i) => { path += i ? ` H${x(p.at).toFixed(2)} V${y(p.remaining).toFixed(2)}` : `M${x(p.at).toFixed(2)} ${y(p.remaining).toFixed(2)}`; });
  const ideal = `M${x(model.start).toFixed(2)} ${y(model.baseline).toFixed(2)} L${x(model.end).toFixed(2)} ${y(0)} H${right}`;
  const summary = `${effort.completed} story points completed; ${effort.remaining} ${sprint.status === "completed" ? "unfinished at close" : "remaining"}; ${effort.scope} total scope.`;
  const note = (sprint.status === "planned" ? "Sprint not started. Dashed line previews ideal effort; actual tracking starts when the sprint begins." : model.hasRecordedHistory ? `Recorded since ${new Date(actual[0].at).toLocaleString()}. Earlier history is unavailable.` : "Only the current state is known. Future changes will build the recorded burndown.") + (sprint.status === "completed" && effort.remaining ? " Unfinished points were returned to Backlog; closing the sprint does not count them as completed." : "");
  return (
    <article className="sprint-burndown-card" data-sprint-chart={sprint.id}>
      <header><div><h3>{sprint.title}</h3><p>{sprint.start} to {sprint.end}</p></div><span className="pill">{sprint.status || "planned"}</span></header>
      <p className="sprint-chart-summary">{summary}</p>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${sprint.title} story-point burndown. ${summary}`}>
        <title>{sprint.title} burndown</title>
        <desc>Solid blue: recorded remaining story points. Dashed: ideal burn from initial scope to zero. Scope additions and reopened tasks can increase remaining effort. No actual line is drawn before recording began.</desc>
        {[0, .25, .5, .75, 1].map((f) => [<line key={`l${f}`} x1={left} x2={right} y1={y(model.maximum * f)} y2={y(model.maximum * f)} className="sprint-chart-grid" />, <text key={`t${f}`} x={left - 10} y={y(model.maximum * f) + 4} textAnchor="end">{num(model.maximum * f)}</text>])}
        <path d={ideal} className="sprint-chart-ideal" />
        {path ? <><path d={path} className="sprint-chart-actual" />{actual.map((p, i) => <circle key={i} cx={x(p.at)} cy={y(p.remaining)} r="3" className="sprint-chart-point"><title>{new Date(p.at).toLocaleString()}: {p.remaining} points remaining</title></circle>)}</> : null}
        <text x={left} y="215">{date(model.axisStart)}</text><text x={right} y="215" textAnchor="end">{date(model.axisEnd)}</text>
      </svg>
      <div className="sprint-chart-legend"><span><i></i>Remaining story points</span><span><i></i>Ideal burndown</span></div>
      <p className="sprint-chart-note">{note}</p>
      {actual.length ? <details><summary>View recorded data</summary><div className="sprint-chart-table"><table><thead><tr><th>Observed</th><th>Scope</th><th>Completed</th><th>Remaining</th></tr></thead><tbody>{actual.map((p, i) => <tr key={i}><td>{p.current ? "Unchanged through " : ""}{new Date(p.at).toLocaleString()}</td><td>{p.scope}</td><td>{p.completed}</td><td>{p.remaining}</td></tr>)}</tbody></table></div></details> : null}
    </article>
  );
}
