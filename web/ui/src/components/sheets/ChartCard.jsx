import { Icon as Glyph } from "../shell/ShellParts.jsx";
import { useEffect, useState } from "react";
import ChartExport from "./ChartExport.jsx";
import { CHART_TYPES, chartData, parseRange, rangeText, ticks } from "../../pages/sheets/charts.js";

const W = 424, H = 196;
const fmt = (n) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, notation: Math.abs(n) >= 100000 ? "compact" : "standard" }).format(n);
const color = (i) => `var(--series-${(i % 5) + 1})`;
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** A bar with rounded corners at the data end only. */
const barPath = (x, y, w, h, side) => {
  const r = Math.min(4, w / 2, h / 2);
  if (side === "up") return `M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}H${x + w - r}q${r} 0 ${r} ${r}V${y + h}Z`;
  if (side === "down") return `M${x} ${y}H${x + w}V${y + h - r}q0 ${r} ${-r} ${r}H${x + r}q${-r} 0 ${-r} ${-r}Z`;
  if (side === "right") return `M${x} ${y}H${x + w - r}q${r} 0 ${r} ${r}V${y + h - r}q0 ${r} ${-r} ${r}H${x}Z`;
  return `M${x + w} ${y}H${x + r}q${-r} 0 ${-r} ${r}V${y + h - r}q0 ${r} ${r} ${r}H${x + w}Z`;
};

function Pie({ labels, values }) {
  let slices = labels.map((label, i) => ({ label, v: values[i] ?? 0 })).filter((s) => s.v > 0).sort((a, b) => b.v - a.v);
  if (slices.length > 5) slices = [...slices.slice(0, 4), { label: "Other", v: slices.slice(4).reduce((t, s) => t + s.v, 0) }];
  const total = slices.reduce((t, s) => t + s.v, 0);
  if (!total) return <p className="sx-chart-empty">A pie needs numbers above zero.</p>;
  let angle = -Math.PI / 2;
  const cx = 100, cy = H / 2, R = 88, at = (a) => `${cx + R * Math.cos(a)} ${cy + R * Math.sin(a)}`;
  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pie chart">
    {slices.map((s, i) => {
      const from = angle, sweep = (s.v / total) * Math.PI * 2; angle += sweep;
      const tip = `${s.label}: ${fmt(s.v)} (${Math.round((s.v / total) * 100)}%)`;
      return <g key={i}>{slices.length === 1 ? <circle cx={cx} cy={cy} r={R} fill={color(0)}><title>{tip}</title></circle>
        : <path d={`M${cx} ${cy}L${at(from)}A${R} ${R} 0 ${sweep > Math.PI ? 1 : 0} 1 ${at(angle)}Z`} fill={color(i)} stroke="var(--surface)" strokeWidth="2"><title>{tip}</title></path>}
        <rect x="212" y={24 + i * 24} width="10" height="10" rx="2" fill={color(i)} /><text x="230" y={33 + i * 24} className="sx-chart-label">{short(s.label, 20)} · {Math.round((s.v / total) * 100)}%</text></g>;
    })}
  </svg>;
}

function Plot({ type, labels, series }) {
  const numbers = series.flatMap((s) => s.values).filter((v) => v !== null);
  if (!numbers.length) return <p className="sx-chart-empty">Select cells with numbers, then set the range above.</p>;
  if (type === "pie") return <Pie labels={labels} values={series[0].values} />;
  const marks = ticks(Math.min(...numbers), Math.max(...numbers)), lo = marks[0], hi = marks[marks.length - 1];
  const sideways = type === "bar", L = sideways ? 88 : 44, B = 22, pw = W - L - 8, ph = H - B - 8;
  const y = (v) => 8 + ph - ((v - lo) / (hi - lo)) * ph, x = (v) => L + ((v - lo) / (hi - lo)) * pw;
  const n = labels.length, band = (sideways ? ph : pw) / Math.max(n, 1), mid = (i) => L + band * (i + 0.5);
  const thick = Math.max(1, Math.min(28, (band * 0.8) / series.length - 2)), group = series.length * (thick + 2) - 2;
  const every = Math.ceil(n / (sideways ? 10 : 7));
  const xs = type === "scatter" ? labels.map(Number) : [], xOk = xs.filter(Number.isFinite), xMarks = xOk.length ? ticks(Math.min(...xOk), Math.max(...xOk)) : [0, 1];
  const sx = (v) => L + ((v - xMarks[0]) / (xMarks[xMarks.length - 1] - xMarks[0])) * pw;
  const tip = (s, i) => `${series.length > 1 ? `${s.name} · ` : ""}${labels[i]}: ${fmt(s.values[i])}`;
  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${type} chart of ${series.map((s) => s.name).join(", ")}`}>
    {marks.map((t) => (sideways
      ? <g key={t}><line x1={x(t)} x2={x(t)} y1="8" y2={8 + ph} className="sx-chart-grid" /><text x={x(t)} y={H - 6} textAnchor="middle">{fmt(t)}</text></g>
      : <g key={t}><line x1={L} x2={W - 8} y1={y(t)} y2={y(t)} className="sx-chart-grid" /><text x={L - 6} y={y(t) + 3} textAnchor="end">{fmt(t)}</text></g>))}
    {type === "scatter" ? xMarks.map((t) => <text key={t} x={sx(t)} y={H - 6} textAnchor="middle">{fmt(t)}</text>)
      : labels.map((label, i) => i % every === 0 && (sideways
        ? <text key={i} x={L - 6} y={8 + band * (i + 0.5) + 3} textAnchor="end">{short(label, 13)}</text>
        : <text key={i} x={mid(i)} y={H - 6} textAnchor="middle">{short(label, 10)}</text>))}
    {series.map((s, k) => {
      if (type === "column") return s.values.map((v, i) => v !== null && <path key={`${k},${i}`} fill={color(k)} d={barPath(mid(i) - group / 2 + k * (thick + 2), Math.min(y(v), y(0)), thick, Math.abs(y(v) - y(0)), v < 0 ? "down" : "up")}><title>{tip(s, i)}</title></path>);
      if (sideways) return s.values.map((v, i) => v !== null && <path key={`${k},${i}`} fill={color(k)} d={barPath(Math.min(x(v), x(0)), 8 + band * (i + 0.5) - group / 2 + k * (thick + 2), Math.abs(x(v) - x(0)), thick, v < 0 ? "left" : "right")}><title>{tip(s, i)}</title></path>);
      const points = s.values.map((v, i) => (v === null || (type === "scatter" && !Number.isFinite(xs[i])) ? null : { i, px: type === "scatter" ? sx(xs[i]) : mid(i), py: y(v) })).filter(Boolean);
      const line = points.map((p) => `${p.px} ${p.py}`).join("L");
      return <g key={k}>
        {type === "area" && points.length > 0 && <path d={`M${points[0].px} ${y(0)}L${line}L${points[points.length - 1].px} ${y(0)}Z`} fill={color(k)} opacity=".18" />}
        {type !== "scatter" && points.length > 1 && <path d={`M${line}`} fill="none" stroke={color(k)} strokeWidth="2" strokeLinejoin="round" />}
        {points.map((p) => <circle key={p.i} cx={p.px} cy={p.py} r="4" fill={color(k)} stroke="var(--surface)" strokeWidth="2"><title>{tip(s, p.i)}</title></circle>)}
      </g>;
    })}
  </svg>;
}

/** A movable chart floating over the grid. Its events stay inside it, so the grid never treats them as cell input. */
export default function ChartCard({ chart, store, onRemoved }) {
  const [range, setRange] = useState(rangeText(chart.range)), ev = store.evaluator();
  useEffect(() => setRange(rangeText(chart.range)), [chart.range.r1, chart.range.c1, chart.range.r2, chart.range.c2]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = chartData(ev, chart.range, chart.type);
  const patch = (next) => store.set({ ...store.get(), charts: store.get().charts.map((c) => (c.id === chart.id ? { ...c, ...next } : c)) });
  const remove = () => { store.set({ ...store.get(), charts: store.get().charts.filter((c) => c.id !== chart.id) }); onRemoved(); };
  const applyRange = () => { const parsed = parseRange(range); if (parsed) patch({ range: parsed }); else setRange(rangeText(chart.range)); };
  const drag = (e) => {
    if (e.button !== 0 || e.target.closest("input,select,button")) return;
    e.preventDefault();
    const before = store.get(), sx = e.clientX, sy = e.clientY;
    const move = (m) => store.quiet({ ...store.get(), charts: store.get().charts.map((c) => (c.id === chart.id ? { ...c, x: Math.max(0, Math.round(chart.x + m.clientX - sx)), y: Math.max(0, Math.round(chart.y + m.clientY - sy)) } : c)) });
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); store.checkpoint(before); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  };
  const stop = (e) => e.stopPropagation();
  return (
    <figure className="sx-chart" style={{ left: chart.x, top: chart.y }} tabIndex={0} aria-label={chart.title || "Chart"} onMouseDown={stop} onDoubleClick={stop} onCopy={stop} onCut={stop} onPaste={stop}
      onKeyDown={(e) => { e.stopPropagation(); if ((e.key === "Delete" || e.key === "Backspace") && e.target === e.currentTarget) { e.preventDefault(); remove(); } }}>
      <div className="sx-chart-head" onMouseDown={drag}>
        <input className="sx-chart-title" aria-label="Chart title" placeholder="Chart title" maxLength={80} value={chart.title} onChange={(e) => patch({ title: e.target.value })} />
        <select aria-label="Chart type" value={chart.type} onChange={(e) => patch({ type: e.target.value })}>{CHART_TYPES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        <input className="sx-chart-range" aria-label="Chart data range" value={range} onChange={(e) => setRange(e.target.value.toUpperCase())} onBlur={applyRange} onKeyDown={(e) => { if (e.key === "Enter") applyRange(); }} />
        <button type="button" aria-label="Delete chart" onClick={remove}><Glyph name="close" /></button>
      </div>
      <Plot type={chart.type} labels={data.labels} series={data.series} />
      {chart.type !== "pie" && data.series.length > 1 && <figcaption>{data.series.map((s, i) => <span key={i}><i style={{ background: color(i) }} />{s.name}</span>)}</figcaption>}
      {data.dropped > 0 && <figcaption>Showing the first {data.series.length} of {data.series.length + data.dropped} series.</figcaption>}
      <ChartExport />
    </figure>
  );
}
