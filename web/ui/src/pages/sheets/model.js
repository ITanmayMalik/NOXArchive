// Immutable sheet data model. Every operation returns a new data object and shares untouched rows with the old one,
// so undo history is just a stack of pointers and React can compare rows by identity.
import { DOC_FONTS, DOC_FONT_IDS } from "../../../../dist/features/document-fonts.js";
import { MAX_ROWS, SHEET_ROWS, MAX_COLS, MAX_TEXT, createEvaluator, displayText, isError, isFormula, rewriteRefs, renameSheetRefs, shiftRefs, cellName, toDate, NUMBER_FORMATS } from "./formula.js";
import { cleanCharts, shiftCharts } from "./charts.js";
import { cleanFilter, shiftFilter, shownText } from "./filter.js";
import { cleanRules, cleanMerges, cleanNames, cleanIndexes, shiftExtras, overlaps, MAX_FROZEN_ROWS, MAX_FROZEN_COLS } from "./rules.js";
import { parseDelimited, toTsv, toCsv } from "./csv.js";

export const DEFAULT_ROWS = 100, DEFAULT_COLS = 26, GROW_STEP = 100, DEFAULT_COL_WIDTH = 104, MIN_COL_WIDTH = 40, MAX_COL_WIDTH = 600;
// Keys of `sheet` this editor writes itself. Anything else (from a newer version or another app) is carried through.
const KNOWN = new Set(["v", "nRows", "nCols", "widths", "fmt", "frozen", "charts", "filter", "name", "tabs", "rules", "merges", "names", "hidRows", "hidCols", "frozenRows", "frozenCols"]);
const FORMATS = new Set(NUMBER_FORMATS.map((f) => f[0])), ALIGNS = new Set(["l", "c", "r"]);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const keyOf = (r, c) => `${r},${c}`;

/** @typedef {{rows:string[][], fmt:Record<string,{b?:1,i?:1,a?:string,n?:string}>, widths:Record<number,number>, frozen:boolean, nRows:number, nCols:number}} SheetData */

export const emptyData = () => ({ rows: [], fmt: {}, widths: {}, charts: [], rules: [], merges: [], names: [], hidRows: [], hidCols: [], frozenRows: 0, frozenCols: 0, frozen: false, nRows: DEFAULT_ROWS, nCols: DEFAULT_COLS });

/** Builds editor data from a stored note (also accepts the read-only CSV preview shape: just `rows`). Untrusted input is clamped. */
export function fromNote(note) {
  const meta = note?.sheet && typeof note.sheet === "object" ? note.sheet : {};
  const rows = (Array.isArray(note?.rows) ? note.rows : []).slice(0, MAX_ROWS).map((row) => (Array.isArray(row) ? row : []).slice(0, MAX_COLS).map((v) => String(v ?? "").slice(0, MAX_TEXT)));
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const fmt = {};
  for (const [k, v] of Object.entries(meta.fmt && typeof meta.fmt === "object" ? meta.fmt : {})) {
    const m = /^(\d+),(\d+)$/.exec(k); if (!m || Number(m[1]) >= MAX_ROWS || Number(m[2]) >= MAX_COLS || !v || typeof v !== "object") continue;
    const f = {}; for (const p of FLAGS) if (v[p]) f[p] = 1; for (const [p, allowed] of Object.entries(CHOICES)) if (allowed.has(v[p])) f[p] = v[p];
    for (const [p, clean] of Object.entries(VALUES)) { const x = clean(v[p]); if (x !== undefined) f[p] = x; }
    if (Object.keys(f).length) fmt[k] = f;
  }
  const widths = {};
  for (const [k, v] of Object.entries(meta.widths && typeof meta.widths === "object" ? meta.widths : {})) if (/^\d+$/.test(k) && Number(k) < MAX_COLS && Number.isFinite(Number(v))) widths[k] = clamp(Math.round(Number(v)), MIN_COL_WIDTH, MAX_COL_WIDTH);
  return {
    rows, fmt, widths, charts: cleanCharts(meta.charts), filter: cleanFilter(meta.filter), ...paneData(meta),
    rules: cleanRules(meta.rules), merges: cleanMerges(meta.merges), names: cleanNames(meta.names), hidRows: cleanIndexes(meta.hidRows, MAX_ROWS), hidCols: cleanIndexes(meta.hidCols, MAX_COLS),
    extra: Object.fromEntries(Object.entries(meta).filter(([k]) => !KNOWN.has(k))),
    nRows: clamp(Math.max(Number(meta.nRows) === 1000 ? 0 : Number(meta.nRows) || 0, DEFAULT_ROWS, Math.ceil((rows.length + 1) / 100) * 100), 1, MAX_ROWS),
    nCols: clamp(Math.max(Number(meta.nCols) || 0, DEFAULT_COLS, width), 1, MAX_COLS),
  };
}

/** `frozen` is the older on/off for row 1 (still what Android reads and writes), so it decides whether any row is frozen. */
function paneData(meta) {
  const rows = clamp(Math.round(Number(meta.frozenRows)) || 0, 0, MAX_FROZEN_ROWS), frozenRows = meta.frozen ? Math.max(rows, 1) : 0;
  return { frozenRows, frozenCols: clamp(Math.round(Number(meta.frozenCols)) || 0, 0, MAX_FROZEN_COLS), frozen: frozenRows > 0 };
}
/** Storable form: `rows` stays a plain array of arrays so the read-only CSV preview and exporters keep working. */
export function toNote(data) {
  let end = data.rows.length; while (end > 0 && data.rows[end - 1].every((v) => v === "")) end--;
  const rows = data.rows.slice(0, end).map((r) => { let e = r.length; while (e > 0 && r[e - 1] === "") e--; return e === r.length ? r : r.slice(0, e); });
  const extras = {};
  for (const k of ["rules", "merges", "names", "hidRows", "hidCols"]) if (data[k]?.length) extras[k] = data[k];
  for (const k of ["frozenRows", "frozenCols"]) if (data[k]) extras[k] = data[k];
  return { rows, sheet: { ...data.extra, ...extras, ...(data.filter ? { filter: data.filter } : {}), v: 1, nRows: data.nRows, nCols: data.nCols, widths: data.widths, fmt: data.fmt, frozen: data.frozen, charts: data.charts ?? [] } };
}
export const rawAt = (data, r, c) => data.rows[r]?.[c] ?? "";
export const colWidth = (data, c) => (data.hidCols?.includes(c) ? 0 : data.widths[c] ?? DEFAULT_COL_WIDTH);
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
    if (r < 0 || c < 0 || r >= Math.max(SHEET_ROWS, data.nRows) || c >= MAX_COLS) continue;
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

const FLAGS = ["b", "i", "u", "s", "bd", "w", "ck"];
/** Cell settings that carry a value: decimals, a dropdown's options and a comment. Each returns undefined to drop it. */
const VALUES = {
  // Font and point size, from the same list documents use.
  ff: (v) => (DOC_FONT_IDS.includes(v) && v !== "sans" ? v : undefined),
  fs: (v) => (Number.isInteger(v) && v >= 5 && v <= 75 ? v : undefined),
  d: (v) => (Number.isInteger(v) && v >= 0 && v <= 10 ? v : undefined),
  dv: (v) => { const o = Array.isArray(v) ? v.map((x) => String(x).slice(0, 200)).filter(Boolean).slice(0, 200) : []; return o.length ? o : undefined; },
  note: (v) => (typeof v === "string" && v.trim() ? v.slice(0, 1000) : undefined),
  // Borders: which sides of the cell (top, right, bottom, left), whether they are thick, and their colour.
  bs: (v) => (typeof v === "string" && /^t?r?b?l?$/.test(v) && v ? v : undefined),
  bw: (v) => (v === 2 ? 2 : undefined),
  bc: (v) => (isHex(v) ? v : undefined),
};
export const COLORS = Object.freeze(["red", "green", "blue", "yellow", "purple", "gray"]);
// A cell colour is one of the named ones, which follow the theme, or any other as #rrggbb.
export const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/.test(v);
const colour = { has: (v) => COLORS.includes(v) || isHex(v) };
/** Black or white, whichever reads better on a picked fill. */
export const inkOn = (hex) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114 > 140000 ? "#111111" : "#ffffff"; };
/** Hue in degrees, saturation and brightness from 0 to 1. */
export function hsvToHex(h, s, v) {
  const part = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0"); };
  return `#${part(5)}${part(3)}${part(1)}`;
}
export function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
/** The inline colours a cell needs for picked (not named) colours. */
export const picked = (f) => ({ fill: isHex(f?.bg) ? f.bg : undefined, ink: isHex(f?.fg) ? f.fg : isHex(f?.bg) && !f.fg ? inkOn(f.bg) : undefined });
const CHOICES = { a: ALIGNS, n: FORMATS, fg: colour, bg: colour };

export const BORDER_KINDS = Object.freeze(["all", "inner", "horizontal", "vertical", "outer", "left", "top", "right", "bottom", "none"]);
const SIDES = ["t", "r", "b", "l"];
/** The bordered sides of a cell. Cells saved before sides could be chosen (bd) have all four. */
export const sidesOf = (f) => f?.bs ?? (f?.bd ? "trbl" : "");
/** A cell's borders drawn inside its box, or undefined. The colour defaults to the text colour of the theme. */
export function borderShadow(f) {
  const sides = sidesOf(f); if (!sides) return undefined;
  const w = f.bw === 2 ? 2 : 1, ink = f.bc ?? "var(--ink)";
  return [...sides].map((s) => `inset ${{ t: `0 ${w}px`, r: `-${w}px 0`, b: `0 -${w}px`, l: `${w}px 0` }[s]} 0 ${ink}`).join(", ");
}

/**
 * The borders menu: adds the chosen edges of the range, or removes every border touching it. A line between two cells
 * is stored once (as the top or left of the lower or right cell) so it is never drawn twice.
 */
export function setBorders(data, range, kind, { thick = false, colour = null } = {}, hidden = []) {
  if (!BORDER_KINDS.includes(kind)) return data;
  const skip = new Set(hidden), fmt = { ...data.fmt };
  const { r1, c1 } = range, r2 = Math.min(range.r2, MAX_ROWS - 1), c2 = Math.min(range.c2, MAX_COLS - 1);
  const change = (r, c, add, remove) => {
    if (r < 0 || c < 0 || r >= MAX_ROWS || c >= MAX_COLS || skip.has(r)) return;
    const k = keyOf(r, c), old = fmt[k];
    if (!add && !sidesOf(old)) return;
    const next = { ...old }, sides = SIDES.filter((s) => add.includes(s) || (sidesOf(old).includes(s) && !remove.includes(s))).join("");
    delete next.bd;
    if (sides) next.bs = sides; else delete next.bs;
    if (add) { if (thick) next.bw = 2; else delete next.bw; if (isHex(colour)) next.bc = colour; else delete next.bc; }
    else if (!sides) { delete next.bw; delete next.bc; }
    if (Object.keys(next).length) fmt[k] = next; else delete fmt[k];
  };
  if (kind === "none") {
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) change(r, c, "", "trbl");
    for (let c = c1; c <= c2; c++) { change(r1 - 1, c, "", "b"); change(r2 + 1, c, "", "t"); }
    for (let r = r1; r <= r2; r++) { change(r, c1 - 1, "", "r"); change(r, c2 + 1, "", "l"); }
    return { ...data, fmt };
  }
  const outer = kind === "all" || kind === "outer", across = ["all", "inner", "horizontal"].includes(kind), down = ["all", "inner", "vertical"].includes(kind);
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    let add = "";
    if ((r === r1 && (outer || kind === "top")) || (r > r1 && across)) add += "t";
    if (c === c2 && (outer || kind === "right")) add += "r";
    if (r === r2 && (outer || kind === "bottom")) add += "b";
    if ((c === c1 && (outer || kind === "left")) || (c > c1 && down)) add += "l";
    if (add) change(r, c, add, "");
  }
  return { ...data, fmt };
}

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
    for (const [p, clean] of Object.entries(VALUES)) if (p in patch) { const x = clean(patch[p]); if (x === undefined) delete next[p]; else next[p] = x; }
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
    const words = series ? null : wordSeries(values);
    for (let i = length; (down ? source.r1 : source.c1) + i <= end; i++) {
      const [r, c] = at(i), from = i % length, [fr, fc] = at(from);
      if (skip.has(r)) continue;
      edits.push({ r, c, v: series ? String(Number((numbers[0] + step * i).toPrecision(12))) : words ? words(i) : shiftRefs(values[from], r - fr, c - fc) });
      const style = data.fmt[keyOf(fr, fc)]; if (style) fmt[keyOf(r, c)] = style; else delete fmt[keyOf(r, c)];
    }
  }
  return { ...setCells(data, edits), fmt };
}

const CYCLES = [
  ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
].flatMap((full) => [full, full.map((w) => w.slice(0, 3))]);
/** What dragging days, months, dates or "Item 1" should write at position i; null when the values are none of those. */
function wordSeries(values) {
  if (values.some((v) => !v || v.startsWith("="))) return null;
  const n = values.length, gap = (a) => (n > 1 ? a[1] - a[0] : 1), even = (a) => a.every((x, i) => !i || x - a[i - 1] === gap(a));
  for (const list of CYCLES) {
    const at = values.map((v) => list.findIndex((w) => w.toLowerCase() === v.trim().toLowerCase()));
    if (at.some((x) => x < 0)) continue;
    const step = n > 1 ? (at[1] - at[0] + list.length) % list.length : 1;
    if (at.some((x, i) => i && (x - at[i - 1] + list.length) % list.length !== step)) continue;
    return (i) => list[(at[0] + step * i) % list.length];
  }
  if (values.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v))) {
    const days = values.map((v) => toDate(v).getTime() / 864e5);
    if (even(days)) return (i) => new Date((days[0] + gap(days) * i) * 864e5).toISOString().slice(0, 10);
  }
  const parts = values.map((v) => /^(.*?)(\d+)$/.exec(v));
  if (parts.every((p) => p && p[1] === parts[0][1]) && parts[0][1]) {
    const nums = parts.map((p) => Number(p[2]));
    if (even(nums)) return (i) => parts[0][1] + Math.max(0, nums[0] + gap(nums) * i);
  }
  return null;
}

/** Merges a range into one cell that keeps the first value in it. Merges it touches are replaced. */
export function mergeRange(data, range) {
  if (range.r1 === range.r2 && range.c1 === range.c2) return data;
  let first = ""; const edits = [];
  for (let r = range.r1; r <= Math.min(range.r2, data.rows.length - 1); r++) for (let c = range.c1; c <= range.c2; c++) { const v = rawAt(data, r, c); if (v) { if (!first) first = v; edits.push({ r, c, v: "" }); } }
  if (first) edits.push({ r: range.r1, c: range.c1, v: first });
  return { ...setCells(data, edits), merges: [...(data.merges ?? []).filter((g) => !overlaps(g, range)), { ...range }] };
}
export function unmergeRange(data, range) {
  const merges = (data.merges ?? []).filter((g) => !overlaps(g, range));
  return merges.length === (data.merges?.length ?? 0) ? data : { ...data, merges };
}

/** Removes rows of a range whose cells all match an earlier row, closing the gap inside the range only. */
export function removeDuplicates(data, { r1, c1, r2, c2 }, header = false) {
  const last = Math.min(r2, usedBounds(data).rMax), seen = new Set(), keep = [];
  for (let r = r1 + (header ? 1 : 0); r <= last; r++) {
    const row = []; for (let c = c1; c <= c2; c++) row.push(rawAt(data, r, c));
    const key = JSON.stringify(row.map((v) => v.trim().toLowerCase()));
    if (!seen.has(key)) { seen.add(key); keep.push({ r, row }); }
  }
  const start = r1 + (header ? 1 : 0), removed = last - start + 1 - keep.length;
  if (removed <= 0) return { data, removed: 0 };
  const edits = [], fmt = { ...data.fmt };
  for (let i = 0; start + i <= last; i++) for (let c = c1; c <= c2; c++) {
    const item = keep[i], r = start + i, style = item && data.fmt[keyOf(item.r, c)];
    edits.push({ r, c, v: item ? item.row[c - c1] : "" });
    if (style) fmt[keyOf(r, c)] = style; else delete fmt[keyOf(r, c)];
  }
  return { data: { ...setCells(data, edits), fmt }, removed };
}

/** Splits each cell of the range's first column into the columns to its right. "" picks the separator found most. */
export function splitColumn(data, { r1, c1, r2 }, separator = "") {
  const cells = []; for (let r = r1; r <= Math.min(r2, data.rows.length - 1); r++) cells.push([r, rawAt(data, r, c1)]);
  const sep = separator || [",", ";", "\t", "|", " "].map((s) => [s, cells.filter(([, v]) => !v.startsWith("=") && v.includes(s)).length]).sort((a, b) => b[1] - a[1])[0][0];
  const edits = [];
  for (const [r, v] of cells) if (!v.startsWith("=") && v.includes(sep)) v.split(sep).forEach((part, j) => edits.push({ r, c: c1 + j, v: part.trim() }));
  return setCells(data, edits);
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
// Which inserts and deletes produced a sheet, so live editing can send them as such instead of as thousands of cells.
const SHAPES = new WeakMap();
const shaped = (from, out, axis, at, n) => (SHAPES.set(out, { from, step: { axis, at, n } }), out);
/** The inserts and deletes that lead from `before` to `after`, or none when something else happened in between. */
export function structuralSince(before, after) {
  const chain = []; let x = after;
  while (x !== before && SHAPES.has(x)) { const m = SHAPES.get(x); chain.unshift(m.step); x = m.from; }
  return x === before ? chain : [];
}
/** Keeps formulas that name tab `sheet` on their data after its rows or columns moved: `shifts` is a list of [axis, at, n]. */
export function followShifts(data, sheet, shifts) {
  const out = withRows(data, mapFormulas(data.rows, (v) => shifts.reduce((s, [axis, at, n]) => rewriteRefs(s, shiftMap(axis, at, n), sheet), v)));
  if (out !== data && SHAPES.has(data)) SHAPES.set(out, SHAPES.get(data));
  return out;
}
/** Keeps formulas on a tab that was renamed. */
export const followRename = (data, from, to) => withRows(data, mapFormulas(data.rows, (v) => renameSheetRefs(v, from, to)));

export function insertRows(data, at, n = 1) {
  if (data.nRows + n > SHEET_ROWS || at < 0) return data;
  let rows = data.rows.slice(); if (at < rows.length) rows.splice(at, 0, ...Array.from({ length: n }, () => []));
  rows = rewriteAll(rows, shiftMap("r", at, n));
  return shaped(data, { ...data, ...shiftExtras(data, "r", at, n), rows, filter: shiftFilter(data.filter, "r", at, n), charts: shiftCharts(data.charts, "r", at, n), nRows: data.nRows + n, fmt: remapFmt(data.fmt, (r, c) => [r >= at ? r + n : r, c]) }, "r", at, n);
}
export function deleteRows(data, at, n = 1) {
  if (data.nRows - n < 1) return data;
  let rows = data.rows.slice(); rows.splice(at, n);
  rows = rewriteAll(rows, shiftMap("r", at, -n));
  return shaped(data, { ...data, ...shiftExtras(data, "r", at, -n), rows, filter: shiftFilter(data.filter, "r", at, -n), charts: shiftCharts(data.charts, "r", at, -n), nRows: data.nRows - n, fmt: remapFmt(data.fmt, (r, c) => (r >= at && r < at + n ? null : [r >= at + n ? r - n : r, c])) }, "r", at, -n);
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
  return shaped(data, { ...data, ...shiftExtras(data, "c", at, n), rows, filter: shiftFilter(data.filter, "c", at, n), charts: shiftCharts(data.charts, "c", at, n), nCols: data.nCols + n, fmt: remapFmt(data.fmt, (r, c) => [r, c >= at ? c + n : c]), widths: remapWidths(data.widths, (c) => (c >= at ? c + n : c)) }, "c", at, n);
}
export function deleteCols(data, at, n = 1) {
  if (data.nCols - n < 1) return data;
  let rows = data.rows.map((row) => (at < row.length ? [...row.slice(0, at), ...row.slice(at + n)] : row));
  rows = rewriteAll(rows, shiftMap("c", at, -n));
  return shaped(data, { ...data, ...shiftExtras(data, "c", at, -n), rows, filter: shiftFilter(data.filter, "c", at, -n), charts: shiftCharts(data.charts, "c", at, -n), nCols: data.nCols - n, fmt: remapFmt(data.fmt, (r, c) => (c >= at && c < at + n ? null : [r, c >= at + n ? c - n : c])), widths: remapWidths(data.widths, (c) => (c >= at && c < at + n ? null : c >= at + n ? c - n : c)) }, "c", at, -n);
}

const kind = (v) => (v === null || v === "" ? 3 : isError(v) ? 2 : typeof v === "number" ? 0 : 1);
/**
 * Sorts data rows (all rows below the frozen header when the header is frozen) by the computed value of column `col`.
 * Blanks always sort last. Formulas move with their row but their references are not rewritten.
 */
export function sortByColumn(data, col, dir = "asc", bounds, ev) {
  const start = bounds?.from ?? (data.frozenRows || (data.frozen ? 1 : 0)), rMax = Math.min(usedBounds(data).rMax, bounds?.to ?? MAX_ROWS);
  if (rMax < start + 1) return data;
  if (data.merges?.some((g) => g.r2 >= start && g.r1 <= rMax)) return data; // a merged cell cannot be split up by sorting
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
  const used = usedBounds(data), spilled = ev.spillBounds(), rMax = Math.max(used.rMax, spilled.rMax), cMax = Math.max(used.cMax, spilled.cMax), out = [];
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

/** The CSS family for a cell's font id, or undefined for the sheet's own. */
export const fontStack = (id) => (id ? DOC_FONTS.find((f) => f.id === id)?.stack : undefined);
