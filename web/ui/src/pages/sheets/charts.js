// Charts are stored with the sheet: a type, the cells they read and where the card sits.
import { MAX_ROWS, MAX_COLS, cellName, colName, parseRef } from "./formula.js";

export const CHART_TYPES = Object.freeze([["column", "Column"], ["bar", "Bar"], ["line", "Line"], ["area", "Area"], ["pie", "Pie"], ["scatter", "Scatter"]]);
const TYPES = new Set(CHART_TYPES.map((t) => t[0]));
export const MAX_CHARTS = 20, MAX_SERIES = 5, MAX_POINTS = 200;
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Untrusted stored charts → a safe list. */
export function cleanCharts(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_CHARTS).flatMap((c, i) => {
    const g = c?.range; if (!g || !TYPES.has(c.type)) return [];
    const r1 = int(g.r1, 0, MAX_ROWS - 1), c1 = int(g.c1, 0, MAX_COLS - 1);
    return [{ id: String(c.id || `chart-${i}`).slice(0, 40), type: c.type, title: String(c.title ?? "").slice(0, 80), x: int(c.x, 0, 20000), y: int(c.y, 0, 200000),
      range: { r1, c1, r2: int(g.r2, r1, MAX_ROWS - 1), c2: int(g.c2, c1, MAX_COLS - 1) } }];
  });
}

export const rangeText = ({ r1, c1, r2, c2 }) => `${cellName(r1, c1)}:${cellName(r2, c2)}`;
export function parseRange(text) {
  const [a, b] = String(text).trim().split(":"), x = parseRef(a || ""), y = parseRef(b || a || "");
  return x && y ? { r1: Math.min(x.r, y.r), c1: Math.min(x.c, y.c), r2: Math.max(x.r, y.r), c2: Math.max(x.c, y.c) } : null;
}

/** Keeps a chart on the same cells when rows (axis "r") or columns (axis "c") are inserted (n > 0) or deleted (n < 0). */
export function shiftCharts(charts, axis, at, n) {
  const lo = axis === "r" ? "r1" : "c1", hi = axis === "r" ? "r2" : "c2";
  return (charts ?? []).flatMap((chart) => {
    let a = chart.range[lo], b = chart.range[hi];
    if (n > 0) { if (a >= at) a += n; if (b >= at) b += n; } else {
      const k = -n, end = at + k;
      if (a >= at && b < end) return []; // everything it showed is gone
      a = a >= end ? a - k : Math.min(a, at);
      b = b >= end ? b - k : Math.min(b, at - 1);
    }
    return [{ ...chart, range: { ...chart.range, [lo]: a, [hi]: b } }];
  });
}

/**
 * Reads a range the way spreadsheets do: a text first row names the series, a text first column names the categories.
 * @returns {{labels:string[], series:{name:string, values:(number|null)[]}[], dropped:number}}
 */
export function chartData(ev, range, type) {
  const { r1, c1, c2 } = range, r2 = Math.min(range.r2, r1 + MAX_POINTS);
  const value = (r, c) => ev.value(r, c), isText = (v) => typeof v === "string" && v !== "";
  const cols = Array.from({ length: c2 - c1 + 1 }, (_, i) => c1 + i), rows = Array.from({ length: r2 - r1 + 1 }, (_, i) => r1 + i);
  const header = rows.length > 1 && cols.some((c) => isText(value(r1, c)));
  const body = header ? rows.slice(1) : rows;
  const labelled = cols.length > 1 && (type === "scatter" || body.some((r) => isText(value(r, c1))));
  const seriesCols = labelled ? cols.slice(1) : cols;
  const limit = type === "pie" ? 1 : type === "scatter" ? 3 : MAX_SERIES;
  return {
    labels: body.map((r) => (labelled ? String(value(r, c1) ?? "") : String(r + 1))),
    series: seriesCols.slice(0, limit).map((c) => ({
      name: (header ? String(value(r1, c) ?? "") : "") || `Column ${colName(c)}`,
      values: body.map((r) => { const v = value(r, c); return typeof v === "number" ? v : null; }),
    })),
    dropped: Math.max(0, seriesCols.length - limit),
  };
}

/** Round axis ticks that cover the data and include zero. */
export function ticks(min, max, count = 4) {
  const lo = Math.min(0, min), hi = Math.max(0, max), span = hi - lo || 1;
  const raw = span / count, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = []; for (let v = Math.floor(lo / step) * step; v < hi + step - step / 1e6; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}
