import { number, percent, shortUnit } from "../../pages/insights/model.js";
import InsightsIcon from "./InsightsIcon.jsx";

const CIRCLE = { cx: 90, cy: 90, r: 68, fill: "none", strokeWidth: 23 };

/** Ring chart with an equivalent legend; the SVG carries a text description for screen readers. */
export default function Donut({ id, caption, segments, total, unit, center, centerLabel }) {
  const unitShort = shortUnit(unit);
  if (!(total > 0)) {
    return (
      <div className="insights-chart-empty">
        <span><InsightsIcon /></span>
        <strong>No {unit} to chart</strong>
        <p>{unit === "story points" ? "Add story point estimates to your work items to see the distribution." : "Create a work item to see progress here."}</p>
      </div>
    );
  }

  const description = segments.map((s) => `${s.label}: ${number(s.value)} ${unit}, ${percent(s.value, total)}`).join(". ");

  const arcs = [];
  let offset = 0;
  for (const segment of segments) {
    if (!(segment.value > 0)) continue;
    const share = (segment.value / total) * 100;
    arcs.push(
      <circle
        key={segment.index}
        {...CIRCLE}
        className={`insights-segment insights-color-${segment.index}`}
        pathLength="100"
        strokeDasharray={`${share} ${100 - share}`}
        strokeDashoffset={-offset}
        transform="rotate(-90 90 90)"
      />,
    );
    offset += share;
  }

  return (
    <div className="insights-ring-layout">
      <div className="insights-ring">
        <svg viewBox="0 0 180 180" role="img" aria-labelledby={`${id}-title ${id}-description`}>
          <title id={`${id}-title`}>{caption}</title>
          <desc id={`${id}-description`}>{description}</desc>
          <circle {...CIRCLE} className="insights-ring-track"></circle>
          {arcs}
        </svg>
        <div className="insights-ring-center" aria-hidden="true">
          <strong>{number(center)}</strong>
          <span>{centerLabel}</span>
        </div>
      </div>
      <ul className="insights-legend">
        {segments.map((segment) => (
          <li key={segment.index}>
            <span className="insights-legend-label">
              <i className={`insights-swatch insights-color-${segment.index}`} aria-hidden="true"></i>
              {segment.label}
            </span>
            <strong>
              {number(segment.value)} <small>{unitShort}</small>
            </strong>
            <span>{percent(segment.value, total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
