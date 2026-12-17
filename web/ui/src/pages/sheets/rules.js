// Things attached to ranges rather than cells: colour rules, merged cells, names, frozen panes and hidden rows or
// columns. All of them move when rows or columns are inserted or deleted.
import { MAX_ROWS, MAX_COLS, isError } from "./formula.js";

export const MAX_RULES = 50, MAX_MERGES = 500, MAX_NAMES = 100, MAX_FROZEN_ROWS = 20, MAX_FROZEN_COLS = 10;
export const RULE_OPS = Object.freeze([
  ["gt", "Greater than"], ["lt", "Less than"], ["eq", "Equal to"], ["ne", "Not equal to"], ["between", "Between"], ["contains", "Text contains"],
  ["filled", "Is not empty"], ["empty", "Is empty"], ["dup", "Is a duplicate"], ["scale", "Colour scale"],
]);
export const RULE_COLORS = Object.freeze(["green", "red", "yellow", "blue", "purple", "gray"]);

const rect = (g) => g && [g.r1, g.c1, g.r2, g.c2].every(Number.isInteger) && g.r1 >= 0 && g.c1 >= 0 && g.r2 >= g.r1 && g.c2 >= g.c1 && g.r2 < MAX_ROWS && g.c2 < MAX_COLS;
const list = (v) => (Array.isArray(v) ? v : []);
export const overlaps = (a, b) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
export const inRect = (g, r, c) => r >= g.r1 && r <= g.r2 && c >= g.c1 && c <= g.c2;

export const cleanRules = (v) => list(v).filter((x) => rect(x) && RULE_OPS.some(([op]) => op === x.op)).slice(0, MAX_RULES)
  .map((x) => ({ id: String(x.id || crypto.randomUUID()), r1: x.r1, c1: x.c1, r2: x.r2, c2: x.c2, op: x.op, a: String(x.a ?? "").slice(0, 200), b: String(x.b ?? "").slice(0, 200), color: RULE_COLORS.includes(x.color) ? x.color : "green" }));
export function cleanMerges(v) {
  const out = [];
  for (const g of list(v)) if (rect(g) && (g.r2 > g.r1 || g.c2 > g.c1) && !out.some((o) => overlaps(o, g)) && out.length < MAX_MERGES) out.push({ r1: g.r1, c1: g.c1, r2: g.r2, c2: g.c2 });
  return out;
}
export const isName = (s) => /^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(s) && !/^[A-Za-z]{1,3}\d+$/.test(s) && !/^(true|false)$/i.test(s);
export const cleanNames = (v) => list(v).filter((x) => rect(x) && isName(String(x.name))).slice(0, MAX_NAMES).map((x) => ({ name: String(x.name), r1: x.r1, c1: x.c1, r2: x.r2, c2: x.c2 }));
export const cleanIndexes = (v, max) => [...new Set(list(v).filter((i) => Number.isInteger(i) && i >= 0 && i < max))].sort((a, b) => a - b);

/** Where one row or column index goes; null when it was deleted. */
export const shiftIndex = (i, at, n) => (n > 0 ? (i >= at ? i + n : i) : i < at ? i : i >= at - n ? i + n : null);
/** A range after rows ("r") or columns ("c") are inserted or deleted; null when nothing of it is left. */
export function shiftRect(g, axis, at, n) {
  const lo = axis === "r" ? "r1" : "c1", hi = axis === "r" ? "r2" : "c2";
  let a = g[lo], b = g[hi];
  if (n > 0) { if (a >= at) a += n; if (b >= at) b += n; }
  else { if (a >= at - n) a += n; else if (a > at) a = at; if (b >= at - n) b += n; else if (b >= at) b = at - 1; }
  return b < a ? null : { ...g, [lo]: a, [hi]: b };
}
export const shiftRects = (items, axis, at, n) => list(items).map((g) => shiftRect(g, axis, at, n)).filter(Boolean);
/** Everything range-based on a sheet, moved together. */
export function shiftExtras(data, axis, at, n) {
  const key = axis === "r" ? "hidRows" : "hidCols", froz = axis === "r" ? "frozenRows" : "frozenCols";
  const out = {
    rules: shiftRects(data.rules, axis, at, n), names: shiftRects(data.names, axis, at, n),
    merges: shiftRects(data.merges, axis, at, n).filter((g) => g.r2 > g.r1 || g.c2 > g.c1),
    [key]: list(data[key]).map((i) => shiftIndex(i, at, n)).filter((i) => i !== null),
  };
  const f = data[froz] ?? 0;
  if (at < f) out[froz] = Math.max(0, n > 0 ? f + n : f - Math.min(-n, f - at));
  return out;
}

/**
 * A function giving the colour a rule puts on a cell: {cls} for a plain rule, {style} for a colour scale.
 * The first rule that matches wins.
 */
export function ruleStyler(data, ev) {
  const rules = data.rules ?? [];
  if (!rules.length) return () => null;
  const stats = new Map();
  const statsOf = (rule) => {
    if (!stats.has(rule.id)) {
      let min = Infinity, max = -Infinity; const seen = new Map();
      for (let r = rule.r1; r <= Math.min(rule.r2, data.rows.length - 1); r++) for (let c = rule.c1; c <= Math.min(rule.c2, data.rows[r].length - 1); c++) {
        const v = ev.value(r, c);
        if (typeof v === "number") { min = Math.min(min, v); max = Math.max(max, v); }
        if (v !== null && v !== "") { const k = String(v).toLowerCase(); seen.set(k, (seen.get(k) ?? 0) + 1); }
      }
      stats.set(rule.id, { min, max, seen });
    }
    return stats.get(rule.id);
  };
  const matches = (rule, v) => {
    const empty = v === null || v === "";
    if (rule.op === "empty") return empty;
    if (empty || isError(v)) return false;
    if (rule.op === "filled") return true;
    if (rule.op === "dup") return statsOf(rule).seen.get(String(v).toLowerCase()) > 1;
    const text = String(v).toLowerCase(), a = rule.a.toLowerCase(), num = typeof v === "number" && rule.a.trim() !== "" && Number.isFinite(Number(rule.a));
    if (rule.op === "contains") return a !== "" && text.includes(a);
    if (rule.op === "eq") return num ? v === Number(rule.a) : text === a;
    if (rule.op === "ne") return num ? v !== Number(rule.a) : text !== a;
    if (!num) return false;
    if (rule.op === "gt") return v > Number(rule.a);
    if (rule.op === "lt") return v < Number(rule.a);
    const lo = Math.min(Number(rule.a), Number(rule.b)), hi = Math.max(Number(rule.a), Number(rule.b));
    return v >= lo && v <= hi;
  };
  return (r, c, v) => {
    for (const rule of rules) {
      if (!inRect(rule, r, c)) continue;
      if (rule.op === "scale") {
        if (typeof v !== "number") continue;
        const { min, max } = statsOf(rule), part = max > min ? (v - min) / (max - min) : 1;
        return { style: `color-mix(in srgb, var(--rule-${rule.color}) ${Math.round(12 + part * 78)}%, transparent)` };
      }
      if (matches(rule, v)) return { cls: `bg-${rule.color}` };
    }
    return null;
  };
}

const LINE = 17;
/** Heights of the rows that need more than the usual one, because a wrapped cell or a merge-free line break asks for it. */
export function wrappedHeights(data, ev, widthOf, textOf, base = 24) {
  const out = new Map();
  for (const [key, f] of Object.entries(data.fmt)) {
    if (!f.w) continue;
    const [r, c] = key.split(",").map(Number), raw = data.rows[r]?.[c];
    if (!raw) continue;
    const width = widthOf(c); if (!width) continue;
    const perLine = Math.max(1, Math.floor((width - 12) / 7));
    const lines = String(textOf(ev.value(r, c), f)).split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0);
    const h = Math.min(400, lines * LINE + (base - LINE));
    if (h > (out.get(r) ?? base)) out.set(r, h);
  }
  return out;
}
