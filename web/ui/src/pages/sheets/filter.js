// Column filters and the visible-row order they produce. A filter is {r1,c1,r2,c2,hide:{[col]:string[]}}: row r1 is the
// header, and `hide` lists the shown values that are switched off, so values typed later stay visible.
import { MAX_ROWS, MAX_COLS, displayText } from "./formula.js";

export const BLANK = "";

export function cleanFilter(f) {
  if (!f || typeof f !== "object") return null;
  const [r1, c1, r2, c2] = [f.r1, f.c1, f.r2, f.c2];
  if (![r1, c1, r2, c2].every(Number.isInteger) || r1 < 0 || c1 < 0 || r2 < r1 || c2 < c1 || r2 >= MAX_ROWS || c2 >= MAX_COLS) return null;
  const hide = {};
  for (const [k, v] of Object.entries(f.hide && typeof f.hide === "object" ? f.hide : {})) if (Number(k) >= c1 && Number(k) <= c2 && Array.isArray(v) && v.length) hide[k] = v.map(String).slice(0, MAX_ROWS);
  return { r1, c1, r2, c2, hide };
}

/** What the cell shows, which is what filters and Find compare against. */
export const shownText = (data, ev, r, c) => (data.rows[r]?.[c] ? displayText(ev.value(r, c), data.fmt[`${r},${c}`]?.n, data.fmt[`${r},${c}`]?.d) : BLANK);

/** Row numbers the filter hides, in order. */
export function hiddenRows(data, ev) {
  const f = data.filter, out = [...(data.hidRows ?? [])];
  const tests = f ? Object.entries(f.hide).map(([c, values]) => [Number(c), new Set(values)]) : [];
  if (tests.length) for (let r = f.r1 + 1; r <= f.r2; r++) if (tests.some(([c, off]) => off.has(shownText(data, ev, r, c)))) out.push(r);
  return [...new Set(out)].sort((a, b) => a - b);
}

/** The distinct shown values of one filtered column, sorted the way a person would expect, blanks last. */
export function columnValues(data, ev, col) {
  const f = data.filter, seen = new Set(f.hide[col] ?? []);
  for (let r = f.r1 + 1; r <= f.r2; r++) seen.add(shownText(data, ev, r, col));
  return [...seen].sort((a, b) => (a === BLANK ? 1 : b === BLANK ? -1 : a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })));
}

/** Maps between sheet rows and their position on screen. `hidden` is sorted. */
export function rowOrder(nRows, hidden) {
  const below = (test) => { let lo = 0, hi = hidden.length; while (lo < hi) { const m = (lo + hi) >> 1; if (test(m)) lo = m + 1; else hi = m; } return lo; };
  const count = nRows - hidden.length;
  const index = (r) => r - below((m) => hidden[m] < r);
  const at = (i) => { const k = Math.max(0, Math.min(count - 1, i)); return k + below((m) => hidden[m] - m <= k); };
  return { count, index, at, isHidden: (r) => hidden[below((m) => hidden[m] < r)] === r, step: (r, d) => at(index(r) + d) };
}

/** Keeps a filter on its data when rows ("r") or columns ("c") are inserted (n > 0) or deleted (n < 0). */
export function shiftFilter(f, axis, at, n) {
  if (!f) return null;
  const lo = axis === "r" ? "r1" : "c1", hi = axis === "r" ? "r2" : "c2";
  let a = f[lo], b = f[hi];
  const gone = (i) => n < 0 && i >= at && i < at - n, move = (i) => (n > 0 ? (i >= at ? i + n : i) : i >= at - n ? i + n : Math.min(i, at));
  if (n < 0 && gone(a) && (axis === "r" || gone(b))) return null; // the header row, or every column, was deleted
  a = move(a); b = n < 0 && b >= at && b < at - n ? at - 1 : move(b);
  if (b < a) return null;
  const hide = axis === "r" ? f.hide : Object.fromEntries(Object.entries(f.hide).filter(([k]) => !gone(Number(k))).map(([k, v]) => [move(Number(k)), v]));
  return { ...f, [lo]: a, [hi]: b, hide };
}
