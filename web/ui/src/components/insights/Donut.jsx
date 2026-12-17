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
  const boundaries = [];
  let offset = 0;
  for (const segment of segments) {
    if (!(segment.value > 0)) continue;
    const share = (segment.value / total) * 100;
    boundaries.push(offset);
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

  const dividers = arcs.length > 1
    ? boundaries.map((at, index) => {
        const angle = (at / 100) * Math.PI * 2 - Math.PI / 2;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        return (
          <line
            key={`div-${index}`}
            className="insights-segment-divider"
            x1={CIRCLE.cx + cos * 55.5}
            y1={CIRCLE.cy + sin * 55.5}
            x2={CIRCLE.cx + cos * 80.5}
            y2={CIRCLE.cy + sin * 80.5}
          />
        );
      })
    : null;

  return (
    <div className="insights-ring-layout">
      <div className="insights-ring">
        <svg viewBox="0 0 180 180" role="img" aria-labelledby={`${id}-title ${id}-description`}>
          <title id={`${id}-title`}>{caption}</title>
          <desc id={`${id}-description`}>{description}</desc>
          <circle {...CIRCLE} className="insights-ring-track"></circle>
          {arcs}
          {dividers}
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
