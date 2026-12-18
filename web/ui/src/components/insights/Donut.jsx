import { number, percent, shortUnit } from "../../pages/insights/model.js";
import InsightsIcon from "./InsightsIcon.jsx";

const CIRCLE = { cx: 90, cy: 90, r: 68, fill: "none", strokeWidth: 23 };

function arcPath(start, end) {
  const startAngle = start * Math.PI * 2 - Math.PI / 2;
  const endAngle = end * Math.PI * 2 - Math.PI / 2;
  const x1 = CIRCLE.cx + Math.cos(startAngle) * CIRCLE.r;
  const y1 = CIRCLE.cy + Math.sin(startAngle) * CIRCLE.r;
  const x2 = CIRCLE.cx + Math.cos(endAngle) * CIRCLE.r;
  const y2 = CIRCLE.cy + Math.sin(endAngle) * CIRCLE.r;
  const largeArc = end - start > 0.5 ? 1 : 0;
  return `M ${x1.toFixed(3)} ${y1.toFixed(3)} A ${CIRCLE.r} ${CIRCLE.r} 0 ${largeArc} 1 ${x2.toFixed(3)} ${y2.toFixed(3)}`;
}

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

  const active = segments.filter((s) => s.value > 0);
  const arcs = [];
  const boundaries = [];
  let offset = 0;
  for (let i = 0; i < active.length; i++) {
    const segment = active[i];
    const fraction = segment.value / total;
    const start = offset;
    const end = i === active.length - 1 ? 1 : Math.min(1, offset + fraction);
    boundaries.push(start);
    const className = `insights-segment insights-color-${segment.index}`;
    arcs.push(
      active.length === 1 || end - start >= 0.9999 ? (
        <circle key={segment.index} {...CIRCLE} className={className} />
      ) : (
        <path
          key={segment.index}
          d={arcPath(start, end)}
          fill="none"
          strokeWidth={CIRCLE.strokeWidth}
          className={className}
        />
      ),
    );
    offset = end;
  }

  const dividers = arcs.length > 1
    ? boundaries.map((at, index) => {
        const angle = at * Math.PI * 2 - Math.PI / 2;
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
