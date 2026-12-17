// Safe spreadsheet formula engine. A hand-written tokenizer + recursive-descent parser produce an AST that is
// interpreted directly. There is no eval, no Function constructor and no property lookup by user-supplied name.
import { FUNCTION_NAMES, buildFunctions } from "./functions.js";

export const MAX_FORMULA = 500;
export const MAX_TEXT = 5000;
export const MAX_ROWS = 5000;
export const MAX_COLS = 100;
const MAX_DEPTH = 64;

/** A spreadsheet error value such as #DIV/0!. Instances are shared singletons. */
export class SheetError { constructor(code) { this.code = code; } toString() { return this.code; } }
export const ERR = Object.freeze({ REF: new SheetError("#REF!"), DIV0: new SheetError("#DIV/0!"), NAME: new SheetError("#NAME?"), VALUE: new SheetError("#VALUE!"), NA: new SheetError("#N/A") });
export const isError = (v) => v instanceof SheetError;
class ParseError extends Error { constructor(error) { super(error.code); this.error = error; } }
const fail = (error) => { throw new ParseError(error); };

export const colName = (c) => { let s = "", n = c + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
export const cellName = (r, c) => `${colName(c)}${r + 1}`;
const colIndex = (letters) => { let n = 0; for (const ch of letters.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const REF_RE = /^\$?([A-Za-z]{1,3})\$?(\d{1,6})$/;
/** Parses "B7" to {r:6,c:1}; null when not a cell reference or out of bounds. */
export function parseRef(text) {
  const m = REF_RE.exec(text); if (!m) return null;
  const c = colIndex(m[1]), r = Number(m[2]) - 1;
  return r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS ? null : { r, c };
}

const NUMERIC = /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i;
/** Literal cell content to a value: number, string or null (empty). A leading apostrophe forces text. */
export function parseLiteral(raw) {
  if (raw === "" || raw == null) return null;
  const s = String(raw);
  if (s[0] === "'" && /^'[=+\-@\d.]/.test(s)) return s.slice(1);
  if (NUMERIC.test(s)) { const n = Number(s); if (Number.isFinite(n)) return n; }
  return s;
}
export const isFormula = (raw) => typeof raw === "string" && raw.length > 1 && raw[0] === "=";

// ---------- tokenizer ----------
const NUM_TOKEN = /(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/iy, IDENT = /[A-Za-z_$][A-Za-z0-9_$]*/y;
function tokenize(src) {
  const out = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === " " || ch === "\t") { i++; continue; }
    if (ch === '"') {
      let s = "", j = i + 1, closed = false;
      while (j < src.length) { if (src[j] === '"') { if (src[j + 1] === '"') { s += '"'; j += 2; continue; } closed = true; j++; break; } s += src[j++]; }
      if (!closed) fail(ERR.VALUE);
      out.push({ t: "str", v: s }); i = j; continue;
    }
    if (ch === "'") {
      let s = "", j = i + 1;
      while (j < src.length && !(src[j] === "'" && src[j + 1] !== "'")) { if (src[j] === "'") j++; s += src[j++]; }
      if (src[j + 1] !== "!") fail(ERR.NAME);
      out.push({ t: "sheet", v: s }); i = j + 2; continue;
    }
    if ((ch >= "0" && ch <= "9") || (ch === "." && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      NUM_TOKEN.lastIndex = i; const m = NUM_TOKEN.exec(src); out.push({ t: "num", v: Number(m[0]) }); i += m[0].length; continue;
    }
    if (/[A-Za-z_$]/.test(ch)) { IDENT.lastIndex = i; const m = IDENT.exec(src), sheet = src[i + m[0].length] === "!"; out.push({ t: sheet ? "sheet" : "id", v: m[0] }); i += m[0].length + (sheet ? 1 : 0); continue; }
    const two = src.slice(i, i + 2);
    if (two === "<=" || two === ">=" || two === "<>") { out.push({ t: "op", v: two }); i += 2; continue; }
    if ("+-*/^&=<>(),:%".includes(ch)) { out.push({ t: "op", v: ch }); i++; continue; }
    fail(ERR.NAME);
  }
  return out;
}

// ---------- parser ----------
const CMP = new Set(["=", "<>", "<", ">", "<=", ">="]);
/** @returns {object} AST; throws ParseError (internal) on invalid syntax. */
function parse(src) {
  const toks = tokenize(src); let p = 0, depth = 0;
  const peek = () => toks[p], isOp = (v) => toks[p]?.t === "op" && toks[p].v === v;
  const enter = () => { if (++depth > MAX_DEPTH) fail(ERR.VALUE); }, leave = () => { depth--; };
  function binary(next, ops) {
    let left = next();
    while (peek()?.t === "op" && ops.has(peek().v)) { const op = toks[p++].v; left = { k: "bin", op, a: left, b: next() }; }
    return left;
  }
  const comparison = () => binary(concat, CMP), concat = () => binary(additive, new Set(["&"])), additive = () => binary(multiplicative, new Set(["+", "-"]));
  const multiplicative = () => binary(power, new Set(["*", "/"])), power = () => binary(unary, new Set(["^"]));
  function unary() {
    if (isOp("-") || isOp("+")) { enter(); const op = toks[p++].v, x = unary(); leave(); return { k: "un", op, x }; }
    let node = primary();
    while (isOp("%")) { p++; node = { k: "bin", op: "/", a: node, b: { k: "num", v: 100 } }; }
    return node;
  }
  function refNode(text) {
    const m = REF_RE.exec(text); if (!m) return null;
    const c = colIndex(m[1]), r = Number(m[2]) - 1;
    return r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS ? { k: "bad" } : { k: "ref", r, c };
  }
  function primary() {
    const tok = toks[p++]; if (!tok) fail(ERR.VALUE);
    if (tok.t === "num") return { k: "num", v: tok.v };
    if (tok.t === "str") return { k: "str", v: tok.v };
    if (tok.t === "op" && tok.v === "(") { enter(); const e = comparison(); leave(); if (!isOp(")")) fail(ERR.VALUE); p++; return e; }
    if (tok.t === "sheet") { // Name!A1 or Name!A1:B2
      if (toks[p]?.t !== "id" || toks[p + 1]?.v === "(" || !REF_RE.test(toks[p].v)) fail(ERR.NAME);
      return { ...primary(), sheet: tok.v };
    }
    if (tok.t === "id") {
      if (isOp("(")) {
        const name = tok.v.toUpperCase(); if (!FUNCTION_NAMES.has(name)) fail(ERR.NAME);
        p++; const args = []; enter();
        if (!isOp(")")) { for (;;) { args.push(comparison()); if (isOp(",")) { p++; continue; } break; } }
        leave(); if (!isOp(")")) fail(ERR.VALUE); p++;
        return { k: "call", name, args };
      }
      const upper = tok.v.toUpperCase();
      if (upper === "TRUE" || upper === "FALSE") return { k: "bool", v: upper === "TRUE" };
      const ref = refNode(tok.v); if (!ref) fail(ERR.NAME);
      if (isOp(":")) {
        p++; const t2 = toks[p++]; if (t2?.t !== "id") fail(ERR.VALUE);
        const r2 = refNode(t2.v); if (!r2) fail(ERR.NAME);
        if (ref.k === "bad" || r2.k === "bad") return { k: "bad" };
        return { k: "range", r1: Math.min(ref.r, r2.r), c1: Math.min(ref.c, r2.c), r2: Math.max(ref.r, r2.r), c2: Math.max(ref.c, r2.c) };
      }
      return ref;
    }
    return fail(ERR.VALUE);
  }
  const ast = comparison();
  if (p < toks.length) fail(ERR.VALUE);
  return ast;
}

const parseCache = new Map();
/** Parses a formula (including the leading "="), cached. Returns {ast} or {error}. */
export function parseFormula(raw) {
  let hit = parseCache.get(raw); if (hit) return hit;
  try {
    if (raw.length > MAX_FORMULA + 1) fail(ERR.VALUE);
    hit = { ast: parse(raw.slice(1)) };
  } catch (e) { if (!(e instanceof ParseError)) throw e; hit = { error: e.error }; }
  if (parseCache.size > 4000) parseCache.clear();
  parseCache.set(raw, hit); return hit;
}

// ---------- evaluation ----------
const isRange = (v) => v !== null && typeof v === "object" && v.k === "range";
function scalar(v) { if (isRange(v)) return v.r1 === v.r2 && v.c1 === v.c2 ? v.get(v.r1, v.c1) : ERR.VALUE; return v; }
function toNumber(v) {
  if (isError(v)) return v;
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  return NUMERIC.test(v) ? Number(v) : ERR.VALUE;
}
function toBool(v) {
  if (isError(v)) return v;
  if (v === null || v === undefined) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  const u = String(v).toUpperCase(); if (u === "TRUE") return true; if (u === "FALSE") return false;
  return ERR.VALUE;
}
const rank = (v) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
function compare(a, b) {
  if (a === null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b === null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === "string") { a = a.toLowerCase(); b = b.toLowerCase(); }
  return a < b ? -1 : a > b ? 1 : 0;
}
export const concatText = (v) => (v === null ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v));
const finite = (n) => (Number.isFinite(n) ? n : ERR.VALUE);

/** Walks populated cells of a range (empty cells are skipped), stopping at the first error. */
function eachInRange(rg, fn) {
  const lastRow = Math.min(rg.r2, rg.rows.length - 1);
  for (let r = rg.r1; r <= lastRow; r++) {
    const row = rg.rows[r], lastCol = Math.min(rg.c2, (row?.length ?? 0) - 1);
    for (let c = rg.c1; c <= lastCol; c++) { const v = rg.get(r, c); if (v !== null) { const stop = fn(v); if (stop !== undefined) return stop; } }
  }
  return undefined;
}
function numbersOf(args, ev, strictScalars = true) {
  const nums = [];
  for (const node of args) {
    const v = ev(node);
    if (isRange(v)) { const bad = eachInRange(v, (x) => (isError(x) ? x : (typeof x === "number" && nums.push(x), undefined))); if (bad) return bad; continue; }
    if (isError(v)) return v;
    if (v === null) continue;
    if (typeof v === "string" && !NUMERIC.test(v)) { if (strictScalars) return ERR.VALUE; continue; }
    const n = toNumber(v); if (isError(n)) return n; nums.push(n);
  }
  return nums;
}
const FUNCS = buildFunctions({ ERR, isError, isRange, scalar, toNumber, toBool, concatText: (v) => concatText(v), compare, finite, eachInRange, numbersOf, numeric: NUMERIC });

function evalAst(ast, ctx, home) {
  const ev = (n) => {
    switch (n.k) {
      case "num": case "str": case "bool": return n.v;
      case "bad": return ERR.REF;
      case "ref": { const s = ctx.sheet(n.sheet, home); return s < 0 ? ERR.REF : ctx.cell(s, n.r, n.c); }
      case "range": { const s = ctx.sheet(n.sheet, home); return s < 0 ? ERR.REF : { k: "range", r1: n.r1, c1: n.c1, r2: n.r2, c2: n.c2, rows: ctx.rows(s), get: (r, c) => ctx.cell(s, r, c) }; }
      case "un": { const x = toNumber(scalar(ev(n.x))); return isError(x) ? x : n.op === "-" ? -x : x; }
      case "call": return FUNCS.get(n.name)(n.args, ev);
      case "bin": {
        const a = scalar(ev(n.a)); if (isError(a)) return a;
        const b = scalar(ev(n.b)); if (isError(b)) return b;
        if (n.op === "&") return concatText(a) + concatText(b);
        if (CMP.has(n.op)) { const d = compare(a, b); return n.op === "=" ? d === 0 : n.op === "<>" ? d !== 0 : n.op === "<" ? d < 0 : n.op === ">" ? d > 0 : n.op === "<=" ? d <= 0 : d >= 0; }
        const x = toNumber(a), y = toNumber(b); if (isError(x)) return x; if (isError(y)) return y;
        switch (n.op) {
          case "+": return finite(x + y); case "-": return finite(x - y); case "*": return finite(x * y);
          case "/": return y === 0 ? ERR.DIV0 : finite(x / y);
          default: return finite(x ** y);
        }
      }
      default: return ERR.VALUE;
    }
  };
  const out = ev(ast);
  return isRange(out) ? scalar(out) : out;
}

/** Formula cells an AST reads (single refs and populated range cells), as [sheet, row, column]. */
function formulaDeps(ast, ctx, home) {
  const deps = [], seen = new Set();
  const add = (s, r, c) => { if (isFormula(ctx.rows(s)[r]?.[c])) { const k = cellKey(s, r, c); if (!seen.has(k)) { seen.add(k); deps.push([s, r, c]); } } };
  (function walk(n) {
    if (n.k === "ref" || n.k === "range") {
      const s = ctx.sheet(n.sheet, home); if (s < 0) return;
      if (n.k === "ref") return add(s, n.r, n.c);
      const rows = ctx.rows(s);
      for (let r = n.r1; r <= Math.min(n.r2, rows.length - 1); r++) { const row = rows[r]; if (!row) continue; for (let c = n.c1; c <= Math.min(n.c2, row.length - 1); c++) add(s, r, c); }
    }
    else if (n.k === "un") walk(n.x);
    else if (n.k === "bin") { walk(n.a); walk(n.b); }
    else if (n.k === "call") n.args.forEach(walk);
  })(ast);
  return deps;
}
const cellKey = (s, r, c) => s * 1e7 + r * 1000 + c;

/**
 * Creates a lazy, memoising evaluator over `rows` (array of arrays of raw strings). Dependency order is resolved with an
 * explicit stack so long chains (running totals over 5,000 rows) cannot overflow the call stack; cycles yield #REF!.
 * `book` lists the workbook's tabs, {sheets:[{name,rows}], self}, so formulas can read Name!A1; `rows` is tab `self`.
 * @returns {{value:(r:number,c:number)=>number|string|boolean|null|SheetError}}
 */
export function createEvaluator(rows, book) {
  const self = book?.self ?? 0, sheets = book ? book.sheets.slice() : [{ rows }];
  sheets[self] = { ...sheets[self], rows };
  const byName = new Map(sheets.map((s, i) => [String(s.name ?? "").toLowerCase(), i]));
  const memo = new Map();
  const literal = (s, r, c) => parseLiteral(sheets[s].rows[r]?.[c]);
  const cell = (s, r, c) => { if (r < 0 || c < 0) return ERR.REF; const k = cellKey(s, r, c); return memo.has(k) ? memo.get(k) : literal(s, r, c); };
  const ctx = { cell, rows: (s) => sheets[s].rows, sheet: (name, home) => (name === undefined ? home : byName.get(name.toLowerCase()) ?? -1) };
  function compute(r0, c0) {
    const raw0 = rows[r0]?.[c0];
    if (!isFormula(raw0)) return literal(self, r0, c0);
    const root = cellKey(self, r0, c0); if (memo.has(root)) return memo.get(root);
    const frame = (s, r, c, k) => ({ s, r, c, k, deps: null, i: 0, cycle: false, ast: null });
    const stack = [frame(self, r0, c0, root)], active = new Set();
    while (stack.length) {
      const f = stack[stack.length - 1];
      if (!f.deps) {
        const parsed = parseFormula(sheets[f.s].rows[f.r][f.c]);
        if (parsed.error) { memo.set(f.k, parsed.error); stack.pop(); continue; }
        f.ast = parsed.ast; f.deps = formulaDeps(f.ast, ctx, f.s); active.add(f.k);
      }
      let pushed = false;
      while (f.i < f.deps.length) {
        const [ds, dr, dc] = f.deps[f.i++], dk = cellKey(ds, dr, dc);
        if (memo.has(dk)) continue;
        if (active.has(dk)) { f.cycle = true; continue; }
        stack.push(frame(ds, dr, dc, dk)); pushed = true; break;
      }
      if (pushed) continue;
      memo.set(f.k, f.cycle ? ERR.REF : evalAst(f.ast, ctx, f.s));
      active.delete(f.k); stack.pop();
    }
    return memo.get(root);
  }
  return { value: compute };
}

/** Convenience for tests and one-off use: evaluates `text` as if typed into A1 of an otherwise empty sheet. */
export const evaluateText = (text, rows = []) => createEvaluator([[text], ...rows.map((r) => r.slice())]).value(0, 0);

// ---------- display ----------
const nf = new Map();
function formatter(kind) {
  if (!nf.has(kind)) nf.set(kind, new Intl.NumberFormat("en-US", kind === "cur" ? { style: "currency", currency: "USD" } : kind === "pct" ? { style: "percent", maximumFractionDigits: 2 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  return nf.get(kind);
}
/** Text shown in a cell for a computed value and optional number format ("num" | "cur" | "pct"). */
export function displayText(v, numFormat) {
  if (v === null || v === undefined) return "";
  if (isError(v)) return v.code;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return numFormat ? formatter(numFormat).format(v) : String(Number(v.toPrecision(12)));
  return v;
}

// ---------- reference rewriting (insert/delete/sort keep formulas pointing at the same data) ----------
// A string, or an optional Name! followed by a cell or a range.
const REF_SCAN = /"(?:[^"]|"")*"|(?<![A-Za-z0-9_$.'])((?:'(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_]*)!)?(\$?[A-Za-z]{1,3}\$?\d{1,6})(?::(\$?[A-Za-z]{1,3}\$?\d{1,6}))?(?![A-Za-z0-9_(!'])/g;
const REF_PARTS = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/;
/** "Sales!" or "'My sheet'!" to the tab name. */
const sheetOf = (prefix) => (prefix[0] === "'" ? prefix.slice(1, -2).replace(/''/g, "'") : prefix.slice(0, -1));
/** A tab name as a formula writes it. */
export const quoteSheet = (name) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

/**
 * Rewrites cell references in formula text (string literals are left alone).
 * @param {string} raw Formula starting with "=".
 * @param {(r:number,c:number,role:"single"|"start"|"end")=>[number,number]|null} map New position, or null when the target is gone.
 * Refs that map to null become A0, which evaluates to #REF!.
 * @param {string} [sheet] Rewrite only references that name this tab; without it, only those that name none.
 */
export function rewriteRefs(raw, map, sheet) {
  if (!isFormula(raw)) return raw;
  const one = (text, role) => {
    const m = REF_PARTS.exec(text); if (!m) return null;
    const r = Number(m[4]) - 1, c = colIndex(m[2]); if (r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS) return null;
    const to = map(r, c, role); return to && to[0] >= 0 && to[1] >= 0 && to[0] < MAX_ROWS && to[1] < MAX_COLS ? `${m[1]}${colName(to[1])}${m[3]}${to[0] + 1}` : null;
  };
  return raw.replace(REF_SCAN, (all, prefix, a, b) => {
    if (all[0] === '"') return all;
    if (sheet === undefined ? prefix : !prefix || sheetOf(prefix).toLowerCase() !== sheet.toLowerCase()) return all;
    const p = prefix ?? "";
    if (!b) return p + (one(a, "single") ?? "A0");
    const x = one(a, "start"), y = one(b, "end");
    return p + (x && y ? `${x}:${y}` : "A0");
  });
}

/** Points references that name tab `from` at `to`. */
export function renameSheetRefs(raw, from, to) {
  if (!isFormula(raw)) return raw;
  return raw.replace(REF_SCAN, (all, prefix) => (all[0] !== '"' && prefix && sheetOf(prefix).toLowerCase() === from.toLowerCase() ? `${quoteSheet(to)}!${all.slice(prefix.length)}` : all));
}

/** Moves relative references by (dr, dc), as copying a formula does. A $ pins that part. */
export function shiftRefs(raw, dr, dc) {
  if (!isFormula(raw)) return raw;
  const move = (text) => {
    const m = REF_PARTS.exec(text); if (!m) return null;
    const c = colIndex(m[2]) + (m[1] ? 0 : dc), r = Number(m[4]) - 1 + (m[3] ? 0 : dr);
    return r >= 0 && c >= 0 && r < MAX_ROWS && c < MAX_COLS ? `${m[1]}${colName(c)}${m[3]}${r + 1}` : null;
  };
  return raw.replace(REF_SCAN, (all, prefix = "", a, b) => {
    if (all[0] === '"') return all;
    if (!b) return prefix + (move(a) ?? "A0");
    const x = move(a), y = move(b); return prefix + (x && y ? `${x}:${y}` : "A0");
  });
}
