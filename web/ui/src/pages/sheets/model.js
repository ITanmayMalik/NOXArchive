// Immutable sheet data model. Every operation returns a new data object and shares untouched rows with the old one,
// so undo history is just a stack of pointers and React can compare rows by identity.
import { MAX_ROWS, MAX_COLS, MAX_TEXT, createEvaluator, displayText, isError, isFormula, rewriteRefs, renameSheetRefs, shiftRefs, cellName } from "./formula.js";
import { cleanCharts, shiftCharts } from "./charts.js";
import { cleanFilter, shiftFilter, shownText } from "./filter.js";
import { parseDelimited, toTsv, toCsv } from "./csv.js";

export const DEFAULT_ROWS = 1000, DEFAULT_COLS = 26, GROW_STEP = 500, DEFAULT_COL_WIDTH = 104, MIN_COL_WIDTH = 40, MAX_COL_WIDTH = 600;
// Keys of `sheet` this editor writes itself. Anything else (from a newer version or another app) is carried through.
const KNOWN = new Set(["v", "nRows", "nCols", "widths", "fmt", "frozen", "charts", "filter", "name", "tabs"]);
const FORMATS = new Set(["num", "cur", "pct"]), ALIGNS = new Set(["l", "c", "r"]);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const keyOf = (r, c) => `${r},${c}`;

/** @typedef {{rows:string[][], fmt:Record<string,{b?:1,i?:1,a?:string,n?:string}>, widths:Record<number,number>, frozen:boolean, nRows:number, nCols:number}} SheetData */

export const emptyData = () => ({ rows: [], fmt: {}, widths: {}, charts: [], frozen: false, nRows: DEFAULT_ROWS, nCols: DEFAULT_COLS });

/** Builds editor data from a stored note (also accepts the read-only CSV preview shape: just `rows`). Untrusted input is clamped. */
export function fromNote(note) {
  const meta = note?.sheet && typeof note.sheet === "object" ? note.sheet : {};
  const rows = (Array.isArray(note?.rows) ? note.rows : []).slice(0, MAX_ROWS).map((row) => (Array.isArray(row) ? row : []).slice(0, MAX_COLS).map((v) => String(v ?? "").slice(0, MAX_TEXT)));
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const fmt = {};
  for (const [k, v] of Object.entries(meta.fmt && typeof meta.fmt === "object" ? meta.fmt : {})) {
    const m = /^(\d+),(\d+)$/.exec(k); if (!m || Number(m[1]) >= MAX_ROWS || Number(m[2]) >= MAX_COLS || !v || typeof v !== "object") continue;
    const f = {}; for (const p of FLAGS) if (v[p]) f[p] = 1; for (const [p, allowed] of Object.entries(CHOICES)) if (allowed.has(v[p])) f[p] = v[p];
    if (Object.keys(f).length) fmt[k] = f;
  }
  const widths = {};
  for (const [k, v] of Object.entries(meta.widths && typeof meta.widths === "object" ? meta.widths : {})) if (/^\d+$/.test(k) && Number(k) < MAX_COLS && Number.isFinite(Number(v))) widths[k] = clamp(Math.round(Number(v)), MIN_COL_WIDTH, MAX_COL_WIDTH);
  return {
    rows, fmt, widths, charts: cleanCharts(meta.charts), filter: cleanFilter(meta.filter), frozen: Boolean(meta.frozen),
    extra: Object.fromEntries(Object.entries(meta).filter(([k]) => !KNOWN.has(k))),
    nRows: clamp(Math.max(Number(meta.nRows) || 0, DEFAULT_ROWS, Math.ceil((rows.length + 1) / 100) * 100), 1, MAX_ROWS),
    nCols: clamp(Math.max(Number(meta.nCols) || 0, DEFAULT_COLS, width), 1, MAX_COLS),
  };
}

/** Storable form: `rows` stays a plain array of arrays so the read-only CSV preview and exporters keep working. */
export function toNote(data) {
  let end = data.rows.length; while (end > 0 && data.rows[end - 1].every((v) => v === "")) end--;
  const rows = data.rows.slice(0, end).map((r) => { let e = r.length; while (e > 0 && r[e - 1] === "") e--; return e === r.length ? r : r.slice(0, e); });
  return { rows, sheet: { ...data.extra, ...(data.filter ? { filter: data.filter } : {}), v: 1, nRows: data.nRows, nCols: data.nCols, widths: data.widths, fmt: data.fmt, frozen: data.frozen, charts: data.charts ?? [] } };
}
export const rawAt = (data, r, c) => data.rows[r]?.[c] ?? "";
export const colWidth = (data, c) => data.widths[c] ?? DEFAULT_COL_WIDTH;
export const usedBounds = (data) => {
  let rMax = -1, cMax = -1;
  data.rows.forEach((row, r) => { for (let c = row.length - 1; c >= 0; c--) if (row[c] !== "") { rMax = r; cMax = Math.max(cMax, c); break; } });
  return { rMax, cMax };
};

/** Normalises a selection {ar,ac,fr,fc} (anchor/focus) to {r1,c1,r2,c2}. */
export const rangeOf = (s) => ({ r1: Math.min(s.ar, s.fr), c1: Math.min(s.ac, s.fc), r2: Math.max(s.ar, s.fr), c2: Math.max(s.ac, s.fc) });

/** Sets many cells at once. Edits outside the sheet limits are ignored; the grid grows to fit. */
export function setCells(data, edits) {
  const rows = data.rows.slice(), copied = new Set(); let nRows = data.nRows, nCols = data.nCols, changed = false;
  for (const { r, c, v } of edits) {
    if (r < 0 || c < 0 || r >= MAX_ROWS || c >= MAX_COLS) continue;
    const text = String(v ?? "").slice(0, MAX_TEXT);
    if ((rows[r]?.[c] ?? "") === text) continue;
    while (rows.length <= r) rows.push([]);
    if (!copied.has(r)) { rows[r] = rows[r].slice(); copied.add(r); }
    const row = rows[r]; while (row.length <= c) row.push("");
    row[c] = text; changed = true; nRows = Math.max(nRows, r + 1); nCols = Math.max(nCols, c + 1);
  }
  return changed ? { ...data, rows, nRows, nCols } : data;
}
export const clearRange = (data, { r1, c1, r2, c2 }, hidden = []) => {
  const skip = new Set(hidden);
  const edits = [];
  for (let r = r1; r <= Math.min(r2, data.rows.length - 1); r++) for (let c = c1; c <= Math.min(c2, data.rows[r].length - 1); c++) if (data.rows[r][c] !== "" && !skip.has(r)) edits.push({ r, c, v: "" });
  return setCells(data, edits);
};

const FLAGS = ["b", "i", "u", "s", "bd"];
export const COLORS = Object.freeze(["red", "green", "blue", "yellow", "purple", "gray"]);
const CHOICES = { a: ALIGNS, n: FORMATS, fg: new Set(COLORS), bg: new Set(COLORS) };

/** Applies a format change to a range. Flags (b, i, u, s, bd) toggle: off when every cell already has it. The rest set or clear (null). */
export function setFormat(data, range, patch, hidden = []) {
  const skip = new Set(hidden);
  const fmt = { ...data.fmt }, { r1, c1 } = range, r2 = Math.min(range.r2, MAX_ROWS - 1), c2 = Math.min(range.c2, MAX_COLS - 1);
  const allOn = (prop) => { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (!skip.has(r) && !fmt[keyOf(r, c)]?.[prop]) return false; return true; };
  const remove = Object.fromEntries(FLAGS.map((p) => [p, patch[p] && allOn(p)]));
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    if (skip.has(r)) continue;
    const k = keyOf(r, c), next = { ...fmt[k] };
    for (const p of FLAGS) if (patch[p]) { if (remove[p]) delete next[p]; else next[p] = 1; }
    for (const [p, allowed] of Object.entries(CHOICES)) if (p in patch) { if (allowed.has(patch[p])) next[p] = patch[p]; else delete next[p]; }
    if (Object.keys(next).length) fmt[k] = next; else delete fmt[k];
  }
  return { ...data, fmt };
}

/**
 * Fills `target` from `source` (which sits at its top or left), as dragging the fill handle does: two or more evenly spaced
 * numbers continue the series, formulas move their relative references, anything else repeats.
 */
export function fillRange(data, source, target, hidden = []) {
  const skip = new Set(hidden);
  const down = target.r2 > source.r2, edits = [], fmt = { ...data.fmt };
  const lines = down ? [source.c1, source.c2] : [source.r1, source.r2];
  const length = down ? source.r2 - source.r1 + 1 : source.c2 - source.c1 + 1, end = down ? Math.min(target.r2, MAX_ROWS - 1) : Math.min(target.c2, MAX_COLS - 1);
  for (let line = lines[0]; line <= lines[1]; line++) {
    const at = (i) => (down ? [source.r1 + i, line] : [line, source.c1 + i]);
    const values = Array.from({ length }, (_, i) => rawAt(data, ...at(i)));
    const numbers = values.map((v) => (v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null));
    const step = length > 1 && numbers.every((n) => n !== null) ? numbers[1] - numbers[0] : null;
    const series = step !== null && numbers.every((n, i) => !i || Math.abs(n - numbers[i - 1] - step) < 1e-9);
    for (let i = length; (down ? source.r1 : source.c1) + i <= end; i++) {
      const [r, c] = at(i), from = i % length, [fr, fc] = at(from);
      if (skip.has(r)) continue;
      edits.push({ r, c, v: series ? String(Number((numbers[0] + step * i).toPrecision(12))) : shiftRefs(values[from], r - fr, c - fc) });
      const style = data.fmt[keyOf(fr, fc)]; if (style) fmt[keyOf(r, c)] = style; else delete fmt[keyOf(r, c)];
    }
  }
  return { ...setCells(data, edits), fmt };
}

/** Cells whose contents include the text, in reading order. */
export function findCells(data, query, hidden = [], ev = createEvaluator(data.rows)) {
  const q = query.toLowerCase(), out = [], skip = new Set(hidden);
  if (q) data.rows.forEach((row, r) => !skip.has(r) && row.forEach((v, c) => { if (v.toLowerCase().includes(q) || shownText(data, ev, r, c).toLowerCase().includes(q)) out.push({ r, c }); }));
  return out;
}
export function replaceAll(data, query, replacement, hidden = [], ev) {
  if (!query) return data;
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  return setCells(data, findCells(data, query, hidden, ev).map(({ r, c }) => ({ r, c, v: rawAt(data, r, c).replace(re, () => replacement) })));
}

/** A SUM of the numbers just above the cell, or failing that just to its left. "" when there are none. */
export function autoSum(data, r, c, ev = createEvaluator(data.rows)) {
  const isNum = (rr, cc) => typeof ev.value(rr, cc) === "number";
  let top = r; while (top > 0 && isNum(top - 1, c)) top--;
  if (top < r) return `=SUM(${cellName(top, c)}:${cellName(r - 1, c)})`;
  let left = c; while (left > 0 && isNum(r, left - 1)) left--;
  return left < c ? `=SUM(${cellName(r, left)}:${cellName(r, c - 1)})` : "";
}

const remapFmt = (fmt, fn) => { const out = {}; for (const [k, v] of Object.entries(fmt)) { const [r, c] = k.split(",").map(Number), t = fn(r, c); if (t) out[keyOf(t[0], t[1])] = v; } return out; };
const remapWidths = (widths, fn) => { const out = {}; for (const [k, v] of Object.entries(widths)) { const t = fn(Number(k)); if (t !== null) out[t] = v; } return out; };

/** Runs `fn` over every formula; rows it leaves unchanged keep their identity. */
const mapFormulas = (rows, fn) => { let changed = false; const out = rows.map((row) => { if (!row.some(isFormula)) return row; const next = row.map((v) => (isFormula(v) ? fn(v) : v)); if (next.every((v, i) => v === row[i])) return row; changed = true; return next; }); return changed ? out : rows; };
const rewriteAll = (rows, map) => mapFormulas(rows, (v) => rewriteRefs(v, map));
/** Where a reference goes when n rows ("r") or columns ("c") are inserted (n > 0) or deleted (n < 0) at `at`. */
export const shiftMap = (axis, at, n) => (r, c, role) => {
  const i = axis === "r" ? r : c, put = (x) => (axis === "r" ? [x, c] : [r, x]);
  if (n > 0) return put(i >= at ? i + n : i);
  return i >= at - n ? put(i + n) : i < at ? put(i) : role === "single" ? null : role === "start" ? put(at) : at > 0 ? put(at - 1) : null;
};
const withRows = (data, rows) => (rows === data.rows ? data : { ...data, rows });
/** Keeps formulas that name tab `sheet` on their data after its rows or columns moved: `shifts` is a list of [axis, at, n]. */
export const followShifts = (data, sheet, shifts) => withRows(data, mapFormulas(data.rows, (v) => shifts.reduce((s, [axis, at, n]) => rewriteRefs(s, shiftMap(axis, at, n), sheet), v)));
/** Keeps formulas on a tab that was renamed. */
export const followRename = (data, from, to) => withRows(data, mapFormulas(data.rows, (v) => renameSheetRefs(v, from, to)));

export function insertRows(data, at, n = 1) {
  if (data.nRows + n > MAX_ROWS || at < 0) return data;
  let rows = data.rows.slice(); if (at < rows.length) rows.splice(at, 0, ...Array.from({ length: n }, () => []));
  rows = rewriteAll(rows, shiftMap("r", at, n));
  return { ...data, rows, filter: shiftFilter(data.filter, "r", at, n), charts: shiftCharts(data.charts, "r", at, n), nRows: data.nRows + n, fmt: remapFmt(data.fmt, (r, c) => [r >= at ? r + n : r, c]) };
}
export function deleteRows(data, at, n = 1) {
  if (data.nRows - n < 1) return data;
  let rows = data.rows.slice(); rows.splice(at, n);
  rows = rewriteAll(rows, shiftMap("r", at, -n));
  return { ...data, rows, filter: shiftFilter(data.filter, "r", at, -n), charts: shiftCharts(data.charts, "r", at, -n), nRows: data.nRows - n, fmt: remapFmt(data.fmt, (r, c) => (r >= at && r < at + n ? null : [r >= at + n ? r - n : r, c])) };
}
/** Deletes the rows of a range that can be seen: rows a filter is hiding stay. */
export function deleteShownRows(data, r1, r2, hidden = []) {
  const skip = new Set(hidden); let next = data;
  for (let r = r2; r >= r1; r--) if (!skip.has(r)) next = deleteRows(next, r);
  return next;
}
export function insertCols(data, at, n = 1) {
  if (data.nCols + n > MAX_COLS || at < 0) return data;
  let rows = data.rows.map((row) => (at < row.length ? [...row.slice(0, at), ...Array(n).fill(""), ...row.slice(at)] : row));
  rows = rewriteAll(rows, shiftMap("c", at, n));
  return { ...data, rows, filter: shiftFilter(data.filter, "c", at, n), charts: shiftCharts(data.charts, "c", at, n), nCols: data.nCols + n, fmt: remapFmt(data.fmt, (r, c) => [r, c >= at ? c + n : c]), widths: remapWidths(data.widths, (c) => (c >= at ? c + n : c)) };
}
export function deleteCols(data, at, n = 1) {
  if (data.nCols - n < 1) return data;
  let rows = data.rows.map((row) => (at < row.length ? [...row.slice(0, at), ...row.slice(at + n)] : row));
  rows = rewriteAll(rows, shiftMap("c", at, -n));
  return { ...data, rows, filter: shiftFilter(data.filter, "c", at, -n), charts: shiftCharts(data.charts, "c", at, -n), nCols: data.nCols - n, fmt: remapFmt(data.fmt, (r, c) => (c >= at && c < at + n ? null : [r, c >= at + n ? c - n : c])), widths: remapWidths(data.widths, (c) => (c >= at && c < at + n ? null : c >= at + n ? c - n : c)) };
}

const kind = (v) => (v === null || v === "" ? 3 : isError(v) ? 2 : typeof v === "number" ? 0 : 1);
/**
 * Sorts data rows (all rows below the frozen header when the header is frozen) by the computed value of column `col`.
 * Blanks always sort last. Formulas move with their row but their references are not rewritten.
 */
export function sortByColumn(data, col, dir = "asc", bounds, ev) {
  const start = bounds?.from ?? (data.frozen ? 1 : 0), rMax = Math.min(usedBounds(data).rMax, bounds?.to ?? MAX_ROWS);
  if (rMax < start + 1) return data;
  const values = ev ?? createEvaluator(data.rows), idx = [];
  for (let r = start; r <= rMax; r++) idx.push({ r, v: values.value(r, col) });
  const sign = dir === "desc" ? -1 : 1;
  idx.sort((a, b) => {
    const ka = kind(a.v), kb = kind(b.v);
    if (ka === 3 || kb === 3) return ka === kb ? a.r - b.r : ka === 3 ? 1 : -1;
    if (ka !== kb) return (ka - kb) * sign;
    const d = ka === 0 ? a.v - b.v : ka === 1 ? String(a.v).localeCompare(String(b.v), undefined, { numeric: true, sensitivity: "base" }) : 0;
    return d ? d * sign : a.r - b.r;
  });
  const rows = data.rows.slice(), map = new Map();
  idx.forEach((item, i) => {
    map.set(item.r, start + i);
    const row = data.rows[item.r] ?? [];
    // A moved formula keeps pointing at cells in its own row (the usual meaning of =B2*2 in a sorted table).
    rows[start + i] = item.r === start + i || !row.some(isFormula) ? row : row.map((v) => (isFormula(v) ? rewriteRefs(v, (r, c) => [r === item.r ? start + i : r, c]) : v));
  });
  return { ...data, rows, fmt: remapFmt(data.fmt, (r, c) => [map.get(r) ?? r, c]) };
}

/** Raw text of a range as TSV (clamped to populated cells so selecting a whole column stays small). */
export function rangeToTsv(data, { r1, c1, r2, c2 }, hidden = []) {
  const { rMax, cMax } = usedBounds(data), out = [], skip = new Set(hidden);
  for (let r = r1; r <= Math.min(r2, Math.max(rMax, r1)); r++) { if (skip.has(r)) continue; const row = []; for (let c = c1; c <= Math.min(c2, Math.max(cMax, c1)); c++) row.push(rawAt(data, r, c)); out.push(row); }
  return toTsv(out);
}
/** Pastes TSV text with its top-left corner at (r, c). @returns {{data:SheetData, range:{r1,c1,r2,c2}}|null} */
export function pasteText(data, r, c, text, hidden = []) {
  const skip = new Set(hidden);
  const { rows } = parseDelimited(text.replace(/\r?\n$/, ""), "\t");
  if (!rows.length) return null;
  const edits = []; let width = 0, at = r, last = r;
  rows.forEach((row) => { while (skip.has(at)) at++; width = Math.max(width, row.length); row.forEach((v, j) => edits.push({ r: at, c: c + j, v })); last = at++; });
  const range = { r1: r, c1: c, r2: Math.min(last, MAX_ROWS - 1), c2: Math.min(c + width - 1, MAX_COLS - 1) };
  return { data: setCells(data, edits), range };
}

/** Computed values for export: every used cell, numbers as numbers. */
export function computedGrid(data, ev = createEvaluator(data.rows)) {
  const { rMax, cMax } = usedBounds(data), out = [];
  for (let r = 0; r <= rMax; r++) { const row = []; for (let c = 0; c <= cMax; c++) { const v = ev.value(r, c); row.push(v === null ? "" : isError(v) ? v.code : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : v); } out.push(row); }
  return out;
}
export const exportCsvText = (data, ev) => toCsv(computedGrid(data, ev));

/** Sum / average / count of numeric cells in a range, for the status bar. */
export function summarize(data, ev, { r1, c1, r2, c2 }, hidden = []) {
  let sum = 0, count = 0; const skip = new Set(hidden);
  for (let r = r1; r <= Math.min(r2, data.rows.length - 1); r++) for (let c = c1; !skip.has(r) && c <= Math.min(c2, (data.rows[r]?.length ?? 0) - 1); c++) { const v = ev.value(r, c); if (typeof v === "number") { sum += v; count++; } }
  return { sum, count, average: count ? sum / count : 0 };
}
export const formatDisplay = (value, f) => displayText(value, f?.n);
