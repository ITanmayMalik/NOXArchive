const W = 640, H = 230, LEFT = 48, RIGHT = 620, TOP = 18, BOTTOM = 190;

/** Calendar labels are fixed to UTC so they do not drift with the viewer's offset. */
const dateLabel = (time) => new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const trim = (value) => Number(value.toFixed(1)).toString();

/** One sprint's story-point burndown, from a precomputed model, with a data table alternative. */
export default function SprintBurndown({ sprint, model, tableNumber }) {
  const { effort, actual } = model;
  const x = (time) => LEFT + ((time - model.axisStart) / (model.axisEnd - model.axisStart)) * (RIGHT - LEFT);
  const y = (value) => BOTTOM - (value / model.maximum) * (BOTTOM - TOP);

  const actualPath = actual
    .map((point, i) => (i ? `H${x(point.at).toFixed(2)} V${y(point.remaining).toFixed(2)}` : `M${x(point.at).toFixed(2)} ${y(point.remaining).toFixed(2)}`))
    .join(" ");
  const idealPath = `M${x(model.start).toFixed(2)} ${y(model.baseline).toFixed(2)} L${x(model.end).toFixed(2)} ${y(0)} H${RIGHT}`;
  const closed = sprint.status === "completed";
  const summary = `${effort.completed} story points completed; ${effort.remaining} ${closed ? "unfinished at close" : "remaining"}; ${effort.scope} total scope.`;

  let note;
  if (sprint.status === "planned") note = "Sprint not started. Dashed line previews ideal effort; actual tracking starts when the sprint begins.";
  else if (model.hasRecordedHistory) note = `Recorded since ${actual[0] ? new Date(actual[0].at).toLocaleString() : "an earlier date"}. Earlier history is unavailable.`;
  else note = "Only the current state is known. Future changes will build the recorded burndown.";
  if (closed && effort.remaining) note += " Unfinished points were returned to Backlog; closing the sprint does not count them as completed.";

  const gridFractions = [0, 0.25, 0.5, 0.75, 1];

  return (
    <article className="sprint-burndown-card" data-sprint-chart={sprint.id}>
      <header>
        <div>
          <h3>{sprint.title}</h3>
          <p>{sprint.start} to {sprint.end}</p>
        </div>
        <span className="pill">{sprint.status || "planned"}</span>
      </header>
      <p className="sprint-chart-summary">{summary}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${sprint.title} story-point burndown. ${summary}`}>
        <title>{sprint.title} burndown</title>
        <desc>
          Solid blue: recorded remaining story points. Dashed: ideal burn from initial scope to zero. Scope additions and reopened tasks can increase remaining effort. No actual line is drawn before recording began.
        </desc>
        {gridFractions.map((fraction) => (
          <g key={fraction}>
            <line x1={LEFT} x2={RIGHT} y1={y(model.maximum * fraction)} y2={y(model.maximum * fraction)} className="sprint-chart-grid"></line>
            <text x={LEFT - 10} y={y(model.maximum * fraction) + 4} textAnchor="end">{trim(model.maximum * fraction)}</text>
          </g>
        ))}
        <path d={idealPath} className="sprint-chart-ideal"></path>
        {actual.length > 0 && (
          <>
            <path d={actualPath} className="sprint-chart-actual"></path>
            {actual.map((point, i) => (
              <circle key={`${point.at}-${i}`} cx={x(point.at)} cy={y(point.remaining)} r="3" className="sprint-chart-point">
                <title>{new Date(point.at).toLocaleString()}: {point.remaining} points remaining</title>
              </circle>
            ))}
          </>
        )}
        <text x={LEFT} y="215">{dateLabel(model.axisStart)}</text>
        <text x={RIGHT} y="215" textAnchor="end">{dateLabel(model.axisEnd)}</text>
      </svg>
      <div className="sprint-chart-legend">
        <span><i></i>Remaining story points</span>
        <span><i></i>Ideal burndown</span>
      </div>
      <p className="sprint-chart-note">{note}</p>
      {actual.length > 0 && (
        <details>
          <summary>View recorded data</summary>
          <div className="sprint-chart-table" role="region" aria-label={`Task or sprint data ${tableNumber}`} tabIndex="0">
            <table>
              <thead>
                <tr>
                  <th>Observed</th>
                  <th>Scope</th>
                  <th>Completed</th>
                  <th>Remaining</th>
                </tr>
              </thead>
              <tbody>
                {actual.map((point, i) => (
                  <tr key={`${point.at}-${i}`}>
                    <td>{point.current ? "Unchanged through " : ""}{new Date(point.at).toLocaleString()}</td>
                    <td>{point.scope}</td>
                    <td>{point.completed}</td>
                    <td>{point.remaining}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </article>
  );
}
