import { MORE_DOCS, buildMore } from "./functions-more.js";
// The one list of spreadsheet functions: the formula engine runs them and the editor suggests them, so a suggestion
// can never produce #NAME?. Each entry is [name, arguments, what it does].
export const FUNCTION_DOCS = Object.freeze([
  ["SUM", "number1, [number2], …", "Adds numbers"], ["AVERAGE", "number1, [number2], …", "Mean of numbers"], ["COUNT", "value1, …", "Counts numbers"],
  ["MIN", "number1, …", "Smallest number"], ["MAX", "number1, …", "Largest number"], ["IF", "test, value_if_true, [value_if_false]", "Chooses by a condition"],
  ["VLOOKUP", "value, table, column, [approximate]", "Looks a value up in the first column"], ["COUNTIF", "range, criteria", "Counts cells that match"],
  ["SUMIF", "range, criteria, [sum_range]", "Adds cells that match"], ["ABS", "number", "Absolute value"], ["AND", "logical1, …", "True when all are true"],
  ["AVERAGEIF", "range, criteria, [average_range]", "Mean of cells that match"], ["CONCAT", "text1, …", "Joins text"], ["CONCATENATE", "text1, …", "Joins text"],
  ["COUNTA", "value1, …", "Counts filled cells"], ["COUNTBLANK", "range", "Counts empty cells"], ["COUNTIFS", "range1, criteria1, …", "Counts with several conditions"],
  ["DATE", "year, month, day", "Builds a date"], ["DAY", "date", "Day of the month"], ["HLOOKUP", "value, table, row, [approximate]", "Looks a value up in the first row"],
  ["IFERROR", "value, value_if_error", "Replaces an error"], ["INDEX", "range, row, [column]", "Value at a position"], ["INT", "number", "Rounds down to a whole number"],
  ["ISBLANK", "value", "True for an empty cell"], ["ISNUMBER", "value", "True for a number"], ["ISTEXT", "value", "True for text"],
  ["LARGE", "range, k", "k-th largest"], ["LEFT", "text, [count]", "Characters from the start"], ["LEN", "text", "Length of text"], ["LOWER", "text", "Lower case"],
  ["MATCH", "value, range, [type]", "Position of a value"], ["MEDIAN", "number1, …", "Middle number"], ["MID", "text, start, count", "Characters from the middle"],
  ["MOD", "number, divisor", "Remainder"], ["MONTH", "date", "Month number"], ["NOT", "logical", "Reverses true and false"], ["NOW", "", "Date and time now"],
  ["OR", "logical1, …", "True when any is true"], ["PI", "", "3.14159…"], ["POWER", "number, power", "Raises to a power"], ["PRODUCT", "number1, …", "Multiplies numbers"],
  ["PROPER", "text", "Capitalises Each Word"], ["RIGHT", "text, [count]", "Characters from the end"], ["ROUND", "number, [digits]", "Rounds a number"],
  ["ROUNDDOWN", "number, [digits]", "Rounds toward zero"], ["ROUNDUP", "number, [digits]", "Rounds away from zero"], ["SMALL", "range, k", "k-th smallest"],
  ["SQRT", "number", "Square root"], ["SUBSTITUTE", "text, old, new", "Replaces text"], ["SUMIFS", "sum_range, range1, criteria1, …", "Adds with several conditions"],
  ["SUMPRODUCT", "range1, range2, …", "Adds the products"], ["TEXTJOIN", "separator, skip_empty, text1, …", "Joins text with a separator"],
  ["TODAY", "", "Today's date"], ["TRIM", "text", "Removes extra spaces"], ["UPPER", "text", "Upper case"], ["VALUE", "text", "Text to number"],
  ["XLOOKUP", "value, lookup_range, return_range, [if_missing]", "Looks a value up"], ["YEAR", "date", "Year of a date"],
  ["FILTER", "range, condition, [if_empty]", "Rows that meet a condition"], ["UNIQUE", "range", "Each different row once"], ["SORT", "range, [column], [ascending]", "A sorted copy"],
  ["TRANSPOSE", "range", "Swaps rows and columns"], ["SEQUENCE", "rows, [columns], [start], [step]", "A run of numbers"],
  ["PIVOT", "range, row_column, value_column, [SUM|COUNT|AVERAGE|MIN|MAX], [across_column]", "Summarises a table with headers"],
  ["TEXT", "value, format", "A number or date as text"],
  ["CEILING", "number, [step]", "Rounds up to a multiple"], ["FLOOR", "number, [step]", "Rounds down to a multiple"], ["TRUNC", "number, [digits]", "Cuts off decimals"],
  ["SIGN", "number", "-1, 0 or 1"], ["EXP", "number", "e to a power"], ["LN", "number", "Natural logarithm"], ["LOG", "number, [base]", "Logarithm"], ["LOG10", "number", "Base-10 logarithm"],
  ["SIN", "angle", "Sine"], ["COS", "angle", "Cosine"], ["TAN", "angle", "Tangent"], ["ASIN", "number", "Inverse sine"], ["ACOS", "number", "Inverse cosine"], ["ATAN", "number", "Inverse tangent"],
  ["RADIANS", "degrees", "Degrees to radians"], ["DEGREES", "radians", "Radians to degrees"], ["RAND", "", "Random number below 1"], ["RANDBETWEEN", "low, high", "Random whole number"],
  ["QUOTIENT", "number, divisor", "Whole part of a division"], ["GCD", "number1, …", "Greatest common divisor"], ["LCM", "number1, …", "Least common multiple"],
  ["FACT", "number", "Factorial"], ["COMBIN", "n, k", "Number of combinations"], ["SUMSQ", "number1, …", "Sum of squares"],
  ["MODE", "number1, …", "Most frequent number"], ["GEOMEAN", "number1, …", "Geometric mean"], ["STDEV", "number1, …", "Standard deviation of a sample"],
  ["STDEVP", "number1, …", "Standard deviation"], ["VAR", "number1, …", "Variance of a sample"], ["VARP", "number1, …", "Variance"],
  ["PERCENTILE", "range, k", "Value at a percentile (0 to 1)"], ["QUARTILE", "range, quart", "Value at a quartile (0 to 4)"], ["RANK", "number, range, [ascending]", "Place of a number in a list"],
  ["AVERAGEIFS", "average_range, range1, criteria1, …", "Mean with several conditions"], ["MAXIFS", "max_range, range1, criteria1, …", "Largest with conditions"], ["MINIFS", "min_range, range1, criteria1, …", "Smallest with conditions"],
  ["IFS", "test1, value1, …", "First true condition"], ["SWITCH", "value, case1, result1, …, [default]", "Picks by matching a value"], ["CHOOSE", "index, value1, …", "Picks by position"],
  ["IFNA", "value, value_if_missing", "Replaces #N/A"], ["XOR", "logical1, …", "True when an odd number are true"],
  ["ISERROR", "value", "True for an error"], ["ISNA", "value", "True for #N/A"], ["ISEVEN", "number", "True for an even number"], ["ISODD", "number", "True for an odd number"],
  ["FIND", "find, text, [start]", "Position, matching case"], ["SEARCH", "find, text, [start]", "Position, ignoring case"], ["REPLACE", "text, start, count, new", "Replaces by position"],
  ["REPT", "text, times", "Repeats text"], ["EXACT", "text1, text2", "True when identical"], ["CHAR", "code", "Character for a code"], ["CODE", "text", "Code of the first character"],
  ["WEEKDAY", "date, [type]", "Day of the week"], ["DAYS", "end, start", "Days between dates"], ["EDATE", "date, months", "Same day months away"],
  ["EOMONTH", "date, months", "End of a month"], ["DATEDIF", "start, end, unit", "Whole years, months or days between"],
  ["ROWS", "range", "Number of rows"], ["COLUMNS", "range", "Number of columns"],
  ["PMT", "rate, periods, present, [future], [due]", "Loan payment"], ["PV", "rate, periods, payment, [future], [due]", "Present value"],
  ["FV", "rate, periods, payment, [present], [due]", "Future value"], ["NPER", "rate, payment, present, [future], [due]", "Number of payments"], ["NPV", "rate, value1, …", "Net present value"],
  ...MORE_DOCS,
]);
export const FUNCTION_NAMES = new Set(FUNCTION_DOCS.map((d) => d[0]));

/** Builds the implementations from the engine's own coercion helpers. */
export function buildFunctions({ ERR, isError, isRange, scalar, toNumber, toBool, concatText, compare, finite, eachInRange, numbersOf, numeric, toDate }) {
  const bad = (x) => isError(x);
  const one = (ev, node) => scalar(ev(node));
  const num = (ev, node) => toNumber(one(ev, node));
  const str = (ev, node) => { const v = one(ev, node); return isError(v) ? v : concatText(v); };
  /** Evaluates the arguments as numbers or text first and returns the first error. */
  const take = (convert, min, max, fn) => (args, ev) => {
    if (args.length < min || args.length > max) return ERR.VALUE;
    const values = args.map((a) => convert(ev, a)); const error = values.find(bad);
    return error ?? fn(...values);
  };
  const rangeArg = (ev, node) => { const v = ev(node); return isRange(v) ? v : isError(v) ? v : { k: "range", r1: 0, c1: 0, r2: 0, c2: 0, get: () => v }; };
  const size = (g) => [g.r2 - g.r1 + 1, g.c2 - g.c1 + 1];
  const at = (g, i, j) => g.get(g.r1 + i, g.c1 + j);
  /** All values of a range, row by row. Trailing rows with nothing stored are not walked. */
  const flat = (g) => { const out = [], last = g.rows ? Math.min(g.r2, Math.max(g.r1, g.rows.length - 1)) : g.r2; for (let r = g.r1; r <= last; r++) for (let c = g.c1; c <= g.c2; c++) out.push(g.get(r, c)); return out; };
  const array = (rows) => ({ k: "array", rows });
  /** A range as rows of values, stopping at the last stored row. */
  function table(ev, node) {
    const v = ev(node); if (isError(v)) return v;
    if (v?.k === "array") return v.rows;
    if (!isRange(v)) return [[v]];
    const last = v.rows ? Math.min(v.r2, v.rows.length - 1) : v.r2, out = [];
    for (let r = v.r1; r <= last; r++) { const row = []; for (let c = v.c1; c <= v.c2; c++) row.push(v.get(r, c)); out.push(row); }
    return out;
  }
  /** A condition such as B2:B9>5, read row by row: returns i → true or false. (a)*(b) is "both", (a)+(b) is "either". */
  function mask(ev, node) {
    if (node.k === "bin" && (node.op === "*" || node.op === "+")) {
      const x = mask(ev, node.a), y = mask(ev, node.b); if (isError(x)) return x; if (isError(y)) return y;
      return (i) => (node.op === "*" ? toBool(x(i)) === true && toBool(y(i)) === true : toBool(x(i)) === true || toBool(y(i)) === true);
    }
    const side = (n) => { const v = ev(n); if (isError(v)) return v; return isRange(v) ? (i) => v.get(v.r1 + i, v.c1) : () => v; };
    if (node.k === "bin" && ["=", "<>", "<", ">", "<=", ">="].includes(node.op)) {
      const x = side(node.a), y = side(node.b); if (isError(x)) return x; if (isError(y)) return y;
      return (i) => { const d = compare(x(i), y(i)), op = node.op; return op === "=" ? d === 0 : op === "<>" ? d !== 0 : op === "<" ? d < 0 : op === ">" ? d > 0 : op === "<=" ? d <= 0 : d >= 0; };
    }
    return side(node);
  }
  const numbersIn = (list) => list.filter((v) => typeof v === "number");
  const AGGREGATES = {
    SUM: (l) => numbersIn(l).reduce((t, v) => t + v, 0), COUNT: (l) => l.filter((v) => v !== null && v !== "").length,
    AVERAGE: (l) => { const n = numbersIn(l); return n.length ? n.reduce((t, v) => t + v, 0) / n.length : 0; },
    MIN: (l) => { const n = numbersIn(l); return n.length ? Math.min(...n) : 0; }, MAX: (l) => { const n = numbersIn(l); return n.length ? Math.max(...n) : 0; },
  };
  /** TEXT(value, "0.00" | "#,##0" | "$#,##0.00" | "0%" | "yyyy-mm-dd" | "mmm d, yyyy" | "dddd"). */
  function asText(v, format) {
    if (/[ymd]/i.test(format)) {
      const d = v === null ? null : toDate(v); if (!d) return ERR.VALUE;
      const name = (options) => d.toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
      return format.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/gi, (t) => {
        const k = t.toLowerCase(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
        return k === "yyyy" ? d.getUTCFullYear() : k === "yy" ? String(d.getUTCFullYear()).slice(2) : k === "mmmm" ? name({ month: "long" }) : k === "mmm" ? name({ month: "short" })
          : k === "mm" ? String(m).padStart(2, "0") : k === "m" ? m : k === "dddd" ? name({ weekday: "long" }) : k === "ddd" ? name({ weekday: "short" }) : k === "dd" ? String(day).padStart(2, "0") : day;
      });
    }
    if (typeof v !== "number") return concatText(v);
    const m = /^([^#0]*)([#0,]*0)(?:\.(0+))?(%?)(.*)$/.exec(format); if (!m) return ERR.VALUE;
    const digits = m[3]?.length ?? 0, n = m[4] ? v * 100 : v;
    return `${n < 0 ? "-" : ""}${m[1]}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: m[2].includes(",") })}${m[4]}${m[5]}`;
  }
  const nums = (args, ev, then, strict = true) => { const n = numbersOf(args, ev, strict); return isError(n) ? n : then(n); };

  /** ">5", "<>done", "apple" → a test for one cell value. */
  function criteria(c) {
    const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(concatText(c)), op = m[1] || "=", text = m[2];
    const want = text !== "" && numeric.test(text) ? Number(text) : text;
    return (v) => {
      if (isError(v)) return false;
      if (v === null) return op === "=" ? want === "" : op === "<>" && want !== "";
      if (typeof want === "number" && typeof v !== "number") return op === "<>";
      const d = compare(v, want);
      return op === "=" ? d === 0 : op === "<>" ? d !== 0 : op === "<" ? d < 0 : op === ">" ? d > 0 : op === "<=" ? d <= 0 : d >= 0;
    };
  }
  /** Which positions satisfy every (range, criteria) pair. */
  function matching(pairs, ev) {
    let keep = null;
    for (let p = 0; p < pairs.length; p += 2) {
      const g = rangeArg(ev, pairs[p]); if (isError(g)) return g;
      const c = one(ev, pairs[p + 1]); if (isError(c)) return c;
      const hits = flat(g).map(criteria(c));
      keep = keep ? keep.map((k, i) => k && !!hits[i]) : hits;
    }
    return keep || [];
  }
  const count = (a, ev) => { const k = matching(a, ev); return isError(k) ? k : k.filter(Boolean).length; };
  const conditional = (finish) => (args, ev) => {
    if (args.length < 2 || args.length > 3) return ERR.VALUE;
    const keep = matching(args.slice(0, 2), ev); if (isError(keep)) return keep;
    const g = rangeArg(ev, args[2] ?? args[0]); if (isError(g)) return g;
    return finish(flat(g).filter((v, i) => keep[i] && typeof v === "number"));
  };
  const total = (n) => finite(n.reduce((a, b) => a + b, 0));
  const lookup = (horizontal) => (args, ev) => {
    if (args.length < 3 || args.length > 4) return ERR.VALUE;
    const key = one(ev, args[0]); if (isError(key)) return key;
    const g = rangeArg(ev, args[1]); if (isError(g)) return g;
    const index = num(ev, args[2]); if (isError(index)) return index;
    const approximate = args[3] ? toBool(one(ev, args[3])) : true; if (isError(approximate)) return approximate;
    const [rows, cols] = size(g), length = horizontal ? cols : rows, width = horizontal ? rows : cols, i = Math.trunc(index) - 1;
    if (i < 0 || i >= width) return ERR.REF;
    let found = -1;
    for (let k = 0; k < length; k++) {
      const v = horizontal ? at(g, 0, k) : at(g, k, 0); if (v === null || isError(v) || typeof v !== typeof key) continue;
      const d = compare(v, key);
      if (d === 0) { found = k; break; }
      if (approximate && d < 0) found = k;
    }
    return found < 0 ? ERR.NA : horizontal ? at(g, i, found) : at(g, found, i);
  };
  const logical = (all) => (args, ev) => {
    if (!args.length) return ERR.VALUE;
    let result = all;
    for (const node of args) { const v = ev(node), list = isRange(v) ? flat(v).filter((x) => x !== null) : [v]; for (const x of list) { const b = toBool(x); if (isError(b)) return b; result = all ? result && b : result || b; } }
    return result;
  };
  const join = (args, ev, separator, skipEmpty) => {
    const out = [];
    for (const node of args) { const v = ev(node), list = isRange(v) ? flat(v) : [v]; for (const x of list) { if (isError(x)) return x; const t = concatText(x); if (t !== "" || !skipEmpty) out.push(t); } }
    const text = out.join(separator); return text.length > 5000 ? ERR.VALUE : text;
  };
  const rounding = (mode) => (args, ev) => {
    if (args.length < 1 || args.length > 2) return ERR.VALUE;
    const x = num(ev, args[0]); if (isError(x)) return x;
    const d = args[1] ? num(ev, args[1]) : 0; if (isError(d)) return d;
    const f = 10 ** Math.max(-15, Math.min(15, Math.trunc(d))), scaled = Math.abs(x) * f, near = Math.abs(scaled - Math.round(scaled)) < 1e-9 ? Math.round(scaled) : scaled;
    return finite(Math.sign(x) * mode(near) / f);
  };
  const side = (from) => (args, ev) => {
    if (args.length < 1 || args.length > 2) return ERR.VALUE;
    const t = str(ev, args[0]); if (isError(t)) return t;
    const n = args[1] ? num(ev, args[1]) : 1; if (isError(n)) return n;
    return n < 0 ? ERR.VALUE : from(t, n);
  };
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const datePart = (index) => take(str, 1, 1, (t) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); return m ? Number(m[index]) : ERR.VALUE; });
  const rankPick = (largest) => (args, ev) => {
    if (args.length !== 2) return ERR.VALUE;
    const k = num(ev, args[1]); if (isError(k)) return k;
    return nums(args.slice(0, 1), ev, (n) => { n.sort((a, b) => (largest ? b - a : a - b)); return n[Math.trunc(k) - 1] ?? ERR.VALUE; });
  };

  const sum = (n) => n.reduce((a, b) => a + b, 0);
  /** A function of all the numbers given. */
  const stat = (fn) => (a, ev) => nums(a, ev, fn);
  const spread = (sample, root) => stat((n) => {
    if (n.length < (sample ? 2 : 1)) return ERR.DIV0;
    const mean = sum(n) / n.length, v = sum(n.map((x) => (x - mean) ** 2)) / (n.length - (sample ? 1 : 0));
    return finite(root ? Math.sqrt(v) : v);
  });
  const percentile = (sorted, k) => { if (!sorted.length || k < 0 || k > 1) return ERR.VALUE; const at = (sorted.length - 1) * k, low = Math.floor(at); return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low); };
  const atRank = (scale) => (a, ev) => {
    if (a.length !== 2) return ERR.VALUE;
    const k = num(ev, a[1]); if (isError(k)) return k;
    return nums(a.slice(0, 1), ev, (n) => percentile(n.sort((x, y) => x - y), scale === 1 ? k : Math.trunc(k) / scale));
  };
  /** A math function of one number; anything it cannot answer is #VALUE!. */
  const math = (fn) => take(num, 1, 1, (x) => { const y = fn(x); return Number.isFinite(y) ? y : ERR.VALUE; });
  const gcd = (x, y) => (y ? gcd(y, x % y) : x);
  const whole = (fn) => stat((n) => (n.length && n.every((x) => x >= 0) ? finite(n.map(Math.trunc).reduce(fn)) : ERR.VALUE));
  const factorial = (n) => { if (n < 0 || n > 170) return ERR.VALUE; let f = 1; for (let i = 2; i <= Math.trunc(n); i++) f *= i; return f; };
  const step = (mode) => (a, ev) => {
    if (a.length < 1 || a.length > 2) return ERR.VALUE;
    const x = num(ev, a[0]), by = a[1] ? num(ev, a[1]) : 1; if (isError(x)) return x; if (isError(by)) return by;
    return by === 0 ? 0 : finite(Number((mode(Number((x / by).toPrecision(12))) * by).toPrecision(12)));
  };
  const onMatches = (finish) => (a, ev) => {
    if (a.length < 3 || a.length % 2 === 0) return ERR.VALUE;
    const k = matching(a.slice(1), ev); if (isError(k)) return k;
    const g = rangeArg(ev, a[0]); if (isError(g)) return g;
    return finish(flat(g).filter((v, i) => k[i] && typeof v === "number"));
  };
  const isKind = (test) => (a, ev) => (a.length === 1 ? test(one(ev, a[0])) : ERR.VALUE);
  const parity = (odd) => take(num, 1, 1, (x) => Math.abs(Math.trunc(x)) % 2 === odd);
  const position = (fold) => (a, ev) => {
    if (a.length < 2 || a.length > 3) return ERR.VALUE;
    const what = str(ev, a[0]), text = str(ev, a[1]), from = a[2] ? num(ev, a[2]) : 1;
    if (isError(what)) return what; if (isError(text)) return text; if (isError(from)) return from;
    const i = from < 1 ? -1 : fold(text).indexOf(fold(what), from - 1);
    return i < 0 ? ERR.VALUE : i + 1;
  };
  const dateArg = (ev, node) => { const v = one(ev, node); if (isError(v)) return v; return (v === null ? null : toDate(v)) || ERR.VALUE; };
  const day = (d) => Math.floor(d.getTime() / 86400000);
  const utc = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const shiftMonth = (end) => (a, ev) => {
    if (a.length !== 2) return ERR.VALUE;
    const d = dateArg(ev, a[0]), n = num(ev, a[1]); if (isError(d)) return d; if (isError(n)) return n;
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + Math.trunc(n), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return utc(y, m, end ? last : Math.min(d.getUTCDate(), last));
  };
  /** Money functions: the standard annuity equation, solved for one of its terms. */
  const annuity = (solve) => (a, ev) => {
    if (a.length < 3 || a.length > 5) return ERR.VALUE;
    const v = a.map((x) => num(ev, x)); const error = v.find(bad); if (error) return error;
    const [rate, two, three, four = 0, due = 0] = v, x = solve(rate, two, three, four, due ? 1 + rate : 1);
    return Number.isFinite(x) ? x : ERR.VALUE;
  };

  return new Map(Object.entries({
    ...buildMore({ ERR, isError, isRange, one, num, str, take, nums, flat, table, array, rangeArg, finite, toDate, numeric }),
    CEILING: step(Math.ceil), FLOOR: step(Math.floor),
    TRUNC: (a, ev) => rounding(Math.floor)(a, ev),
    SIGN: math(Math.sign), EXP: math(Math.exp), LN: math(Math.log), LOG10: math(Math.log10),
    LOG: (a, ev) => { if (a.length < 1 || a.length > 2) return ERR.VALUE; const x = num(ev, a[0]), b = a[1] ? num(ev, a[1]) : 10; if (isError(x)) return x; if (isError(b)) return b; const y = Math.log(x) / Math.log(b); return Number.isFinite(y) ? Number(y.toPrecision(14)) : ERR.VALUE; },
    SIN: math(Math.sin), COS: math(Math.cos), TAN: math(Math.tan), ASIN: math(Math.asin), ACOS: math(Math.acos), ATAN: math(Math.atan),
    RADIANS: math((x) => (x * Math.PI) / 180), DEGREES: math((x) => (x * 180) / Math.PI),
    RAND: (a) => (a.length ? ERR.VALUE : Math.random()),
    RANDBETWEEN: take(num, 2, 2, (l, h) => (Math.ceil(l) > Math.floor(h) ? ERR.VALUE : Math.ceil(l) + Math.floor(Math.random() * (Math.floor(h) - Math.ceil(l) + 1)))),
    QUOTIENT: take(num, 2, 2, (x, y) => (y === 0 ? ERR.DIV0 : Math.trunc(x / y))),
    GCD: whole(gcd), LCM: whole((x, y) => (x && y ? (x / gcd(x, y)) * y : 0)),
    FACT: take(num, 1, 1, factorial),
    COMBIN: take(num, 2, 2, (n, k) => { n = Math.trunc(n); k = Math.trunc(k); if (k < 0 || n < k) return ERR.VALUE; let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i; return finite(Math.round(c)); }),
    SUMSQ: stat((n) => finite(sum(n.map((x) => x * x)))),
    MODE: stat((n) => { const seen = new Map(); let best = null, most = 1; for (const x of n) { const c = (seen.get(x) || 0) + 1; seen.set(x, c); if (c > most) { most = c; best = x; } } return best ?? ERR.NA; }),
    GEOMEAN: stat((n) => (n.length && n.every((x) => x > 0) ? Math.exp(sum(n.map(Math.log)) / n.length) : ERR.VALUE)),
    STDEV: spread(true, true), STDEVP: spread(false, true), VAR: spread(true, false), VARP: spread(false, false),
    PERCENTILE: atRank(1), QUARTILE: atRank(4),
    RANK: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const x = num(ev, a[0]), up = a[2] ? toBool(one(ev, a[2])) : false; if (isError(x)) return x; if (isError(up)) return up;
      return nums(a.slice(1, 2), ev, (n) => (n.includes(x) ? 1 + n.filter((v) => (up ? v < x : v > x)).length : ERR.NA));
    },
    AVERAGEIFS: onMatches((n) => (n.length ? sum(n) / n.length : ERR.DIV0)),
    MAXIFS: onMatches((n) => (n.length ? n.reduce((x, y) => Math.max(x, y)) : 0)), MINIFS: onMatches((n) => (n.length ? n.reduce((x, y) => Math.min(x, y)) : 0)),
    IFS: (a, ev) => {
      if (!a.length || a.length % 2) return ERR.VALUE;
      for (let i = 0; i < a.length; i += 2) { const c = toBool(one(ev, a[i])); if (isError(c)) return c; if (c) return one(ev, a[i + 1]); }
      return ERR.NA;
    },
    SWITCH: (a, ev) => {
      if (a.length < 3) return ERR.VALUE;
      const key = one(ev, a[0]); if (isError(key)) return key;
      let i = 1;
      for (; i + 1 < a.length; i += 2) { const v = one(ev, a[i]); if (isError(v)) return v; if (typeof v === typeof key && compare(v, key) === 0) return one(ev, a[i + 1]); }
      return i < a.length ? one(ev, a[i]) : ERR.NA;
    },
    CHOOSE: (a, ev) => { if (a.length < 2) return ERR.VALUE; const i = num(ev, a[0]); if (isError(i)) return i; return i >= 1 && i < a.length ? one(ev, a[Math.trunc(i)]) : ERR.VALUE; },
    IFNA: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const v = one(ev, a[0]); return v === ERR.NA ? one(ev, a[1]) : v; },
    XOR: (a, ev) => { if (!a.length) return ERR.VALUE; let odd = false; for (const node of a) { const v = ev(node), list = isRange(v) ? flat(v).filter((x) => x !== null) : [v]; for (const x of list) { const b = toBool(x); if (isError(b)) return b; odd = odd !== b; } } return odd; },
    ISERROR: isKind((v) => isError(v)), ISNA: isKind((v) => v === ERR.NA), ISEVEN: parity(0), ISODD: parity(1),
    FIND: position((t) => t), SEARCH: position((t) => t.toLowerCase()),
    REPLACE: (a, ev) => {
      if (a.length !== 4) return ERR.VALUE;
      const t = str(ev, a[0]), s = num(ev, a[1]), n = num(ev, a[2]), add = str(ev, a[3]); const error = [t, s, n, add].find(bad); if (error) return error;
      if (s < 1 || n < 0) return ERR.VALUE;
      const out = t.slice(0, s - 1) + add + t.slice(s - 1 + n); return out.length > 5000 ? ERR.VALUE : out;
    },
    REPT: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const t = str(ev, a[0]), n = num(ev, a[1]); if (isError(t)) return t; if (isError(n)) return n; return n < 0 || t.length * n > 5000 ? ERR.VALUE : t.repeat(Math.trunc(n)); },
    EXACT: take(str, 2, 2, (x, y) => x === y),
    CHAR: take(num, 1, 1, (n) => (n >= 1 && n <= 0x10ffff ? String.fromCodePoint(Math.trunc(n)) : ERR.VALUE)),
    CODE: take(str, 1, 1, (t) => (t ? t.codePointAt(0) : ERR.VALUE)),
    WEEKDAY: (a, ev) => { if (a.length < 1 || a.length > 2) return ERR.VALUE; const d = dateArg(ev, a[0]), type = a[1] ? num(ev, a[1]) : 1; if (isError(d)) return d; if (isError(type)) return type; const w = d.getUTCDay(); return type === 2 ? ((w + 6) % 7) + 1 : type === 3 ? (w + 6) % 7 : w + 1; },
    DAYS: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const end = dateArg(ev, a[0]), start = dateArg(ev, a[1]); return isError(end) ? end : isError(start) ? start : day(end) - day(start); },
    EDATE: shiftMonth(false), EOMONTH: shiftMonth(true),
    DATEDIF: (a, ev) => {
      if (a.length !== 3) return ERR.VALUE;
      const s = dateArg(ev, a[0]), e = dateArg(ev, a[1]), unit = str(ev, a[2]); if (isError(s)) return s; if (isError(e)) return e; if (isError(unit)) return unit;
      if (day(e) < day(s)) return ERR.VALUE;
      const months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + e.getUTCMonth() - s.getUTCMonth() - (e.getUTCDate() < s.getUTCDate() ? 1 : 0), u = unit.toUpperCase();
      return u === "D" ? day(e) - day(s) : u === "M" ? months : u === "Y" ? Math.floor(months / 12) : ERR.VALUE;
    },
    ROWS: (a, ev) => { if (a.length !== 1) return ERR.VALUE; const g = rangeArg(ev, a[0]); return isError(g) ? g : size(g)[0]; },
    COLUMNS: (a, ev) => { if (a.length !== 1) return ERR.VALUE; const g = rangeArg(ev, a[0]); return isError(g) ? g : size(g)[1]; },
    PMT: annuity((r, n, pv, fv, k) => (r === 0 ? -(pv + fv) / n : (-r * (pv * (1 + r) ** n + fv)) / (k * ((1 + r) ** n - 1)))),
    PV: annuity((r, n, pmt, fv, k) => (r === 0 ? -(fv + pmt * n) : -(fv + (pmt * k * ((1 + r) ** n - 1)) / r) / (1 + r) ** n)),
    FV: annuity((r, n, pmt, pv, k) => (r === 0 ? -(pv + pmt * n) : -(pv * (1 + r) ** n + (pmt * k * ((1 + r) ** n - 1)) / r))),
    NPER: annuity((r, pmt, pv, fv, k) => (r === 0 ? -(pv + fv) / pmt : Math.log((pmt * k - fv * r) / (pmt * k + pv * r)) / Math.log(1 + r))),
    NPV: (a, ev) => { if (a.length < 2) return ERR.VALUE; const r = num(ev, a[0]); if (isError(r)) return r; return nums(a.slice(1), ev, (n) => finite(sum(n.map((x, i) => x / (1 + r) ** (i + 1))))); },
    SUM: (a, ev) => nums(a, ev, total),
    AVERAGE: (a, ev) => nums(a, ev, (n) => (n.length ? total(n) / n.length : ERR.DIV0)),
    MIN: (a, ev) => nums(a, ev, (n) => (n.length ? n.reduce((x, y) => Math.min(x, y)) : 0)),
    MAX: (a, ev) => nums(a, ev, (n) => (n.length ? n.reduce((x, y) => Math.max(x, y)) : 0)),
    COUNT: (a, ev) => nums(a, ev, (n) => n.length, false),
    PRODUCT: (a, ev) => nums(a, ev, (n) => (n.length ? finite(n.reduce((x, y) => x * y, 1)) : 0)),
    MEDIAN: (a, ev) => nums(a, ev, (n) => { if (!n.length) return ERR.VALUE; n.sort((x, y) => x - y); const h = n.length >> 1; return n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2; }),
    IF: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const c = toBool(one(ev, a[0])); if (isError(c)) return c;
      return c ? one(ev, a[1]) : a[2] ? one(ev, a[2]) : false;
    },
    IFERROR: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const v = one(ev, a[0]); return isError(v) ? one(ev, a[1]) : v; },
    AND: logical(true), OR: logical(false),
    NOT: (a, ev) => { if (a.length !== 1) return ERR.VALUE; const b = toBool(one(ev, a[0])); return isError(b) ? b : !b; },
    ABS: take(num, 1, 1, Math.abs), INT: take(num, 1, 1, Math.floor), PI: take(num, 0, 0, () => Math.PI),
    SQRT: take(num, 1, 1, (x) => (x < 0 ? ERR.VALUE : Math.sqrt(x))), POWER: take(num, 2, 2, (x, y) => finite(x ** y)),
    MOD: take(num, 2, 2, (x, y) => (y === 0 ? ERR.DIV0 : finite(x - y * Math.floor(x / y)))),
    ROUND: rounding(Math.round), ROUNDUP: rounding(Math.ceil), ROUNDDOWN: rounding(Math.floor),
    LARGE: rankPick(true), SMALL: rankPick(false),
    COUNTA: (a, ev) => { let n = 0; for (const node of a) { const v = ev(node); if (isRange(v)) eachInRange(v, () => { n++; }); else if (v !== null) n++; } return n; },
    COUNTBLANK: (a, ev) => { if (a.length !== 1) return ERR.VALUE; const g = rangeArg(ev, a[0]); if (isError(g)) return g; const [r, c] = size(g); let filled = 0; eachInRange(g, (v) => { if (v !== "") filled++; }); return r * c - filled; },
    COUNTIF: (a, ev) => (a.length === 2 ? count(a, ev) : ERR.VALUE),
    COUNTIFS: (a, ev) => (a.length && a.length % 2 === 0 ? count(a, ev) : ERR.VALUE),
    SUMIF: conditional(total), AVERAGEIF: conditional((n) => (n.length ? total(n) / n.length : ERR.DIV0)),
    SUMIFS: (a, ev) => {
      if (a.length < 3 || a.length % 2 === 0) return ERR.VALUE;
      const k = matching(a.slice(1), ev); if (isError(k)) return k;
      const g = rangeArg(ev, a[0]); if (isError(g)) return g;
      return total(flat(g).filter((v, i) => k[i] && typeof v === "number"));
    },
    SUMPRODUCT: (a, ev) => {
      const lists = []; for (const node of a) { const g = rangeArg(ev, node); if (isError(g)) return g; lists.push(flat(g)); }
      if (!lists.length || lists.some((l) => l.length !== lists[0].length)) return ERR.VALUE;
      return total(lists[0].map((_, i) => lists.reduce((p, l) => p * (typeof l[i] === "number" ? l[i] : 0), 1)));
    },
    VLOOKUP: lookup(false), HLOOKUP: lookup(true),
    XLOOKUP: (a, ev) => {
      if (a.length < 3 || a.length > 4) return ERR.VALUE;
      const key = one(ev, a[0]); if (isError(key)) return key;
      const from = rangeArg(ev, a[1]), to = rangeArg(ev, a[2]); if (isError(from)) return from; if (isError(to)) return to;
      const i = flat(from).findIndex((v) => v !== null && !isError(v) && typeof v === typeof key && compare(v, key) === 0);
      if (i < 0) return a[3] ? one(ev, a[3]) : ERR.NA;
      const [, cols] = size(to); return at(to, Math.floor(i / cols), i % cols);
    },
    MATCH: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const key = one(ev, a[0]); if (isError(key)) return key;
      const g = rangeArg(ev, a[1]); if (isError(g)) return g;
      const type = a[2] ? num(ev, a[2]) : 1; if (isError(type)) return type;
      let found = -1; const values = flat(g);
      for (let i = 0; i < values.length; i++) { const v = values[i]; if (v === null || isError(v) || typeof v !== typeof key) continue; const d = compare(v, key); if (d === 0) { found = i; break; } if ((type > 0 && d < 0) || (type < 0 && d > 0)) found = i; }
      return found < 0 ? ERR.NA : found + 1;
    },
    INDEX: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const g = rangeArg(ev, a[0]); if (isError(g)) return g;
      let r = num(ev, a[1]), c = a[2] ? num(ev, a[2]) : 1; if (isError(r)) return r; if (isError(c)) return c;
      const [rows, cols] = size(g); if (rows === 1 && !a[2]) { c = r; r = 1; }
      return r < 1 || c < 1 || r > rows || c > cols ? ERR.REF : at(g, Math.trunc(r) - 1, Math.trunc(c) - 1);
    },
    CONCAT: (a, ev) => join(a, ev, "", false), CONCATENATE: (a, ev) => join(a, ev, "", false),
    TEXTJOIN: (a, ev) => { if (a.length < 3) return ERR.VALUE; const s = str(ev, a[0]); if (isError(s)) return s; const skip = toBool(one(ev, a[1])); return isError(skip) ? skip : join(a.slice(2), ev, s, skip); },
    LEN: take(str, 1, 1, (t) => t.length), UPPER: take(str, 1, 1, (t) => t.toUpperCase()), LOWER: take(str, 1, 1, (t) => t.toLowerCase()),
    PROPER: take(str, 1, 1, (t) => t.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())),
    TRIM: take(str, 1, 1, (t) => t.trim().replace(/ {2,}/g, " ")),
    LEFT: side((t, n) => t.slice(0, n)), RIGHT: side((t, n) => t.slice(Math.max(0, t.length - n))),
    MID: (a, ev) => { if (a.length !== 3) return ERR.VALUE; const t = str(ev, a[0]), s = num(ev, a[1]), n = num(ev, a[2]); return isError(t) ? t : isError(s) ? s : isError(n) ? n : s < 1 || n < 0 ? ERR.VALUE : t.substr(s - 1, n); },
    SUBSTITUTE: take(str, 3, 3, (t, from, to) => { if (!from) return t; const out = t.split(from).join(to); return out.length > 5000 ? ERR.VALUE : out; }),
    VALUE: take(str, 1, 1, (t) => (numeric.test(t) ? Number(t) : ERR.VALUE)),
    ISBLANK: (a, ev) => (a.length === 1 ? one(ev, a[0]) === null : ERR.VALUE),
    ISNUMBER: (a, ev) => (a.length === 1 ? typeof one(ev, a[0]) === "number" : ERR.VALUE),
    ISTEXT: (a, ev) => (a.length === 1 ? typeof one(ev, a[0]) === "string" : ERR.VALUE),
    TODAY: (a) => (a.length ? ERR.VALUE : iso(new Date())),
    NOW: (a) => { if (a.length) return ERR.VALUE; const d = new Date(); return `${iso(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; },
    FILTER: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const rows = table(ev, a[0]); if (isError(rows)) return rows;
      const keep = mask(ev, a[1]); if (isError(keep)) return keep;
      const out = rows.filter((row, i) => toBool(keep(i)) === true);
      return out.length ? array(out) : a[2] ? one(ev, a[2]) : ERR.NA;
    },
    UNIQUE: (a, ev) => {
      if (a.length !== 1) return ERR.VALUE;
      const rows = table(ev, a[0]); if (isError(rows)) return rows;
      const seen = new Set();
      return array(rows.filter((row) => { const k = JSON.stringify(row.map((v) => String(v ?? "").toLowerCase())); if (row.every((v) => v === null) || seen.has(k)) return false; seen.add(k); return true; }));
    },
    SORT: (a, ev) => {
      if (a.length < 1 || a.length > 3) return ERR.VALUE;
      const rows = table(ev, a[0]); if (isError(rows)) return rows;
      const col = a[1] ? num(ev, a[1]) : 1; if (isError(col)) return col;
      const up = a[2] ? toBool(one(ev, a[2])) : true; if (isError(up)) return up;
      if (col < 1 || col > (rows[0]?.length ?? 0)) return ERR.VALUE;
      const k = col - 1;
      return array(rows.filter((row) => row.some((v) => v !== null)).sort((x, y) => (x[k] === null || y[k] === null ? (x[k] === null) - (y[k] === null) : compare(x[k], y[k]) * (up ? 1 : -1))));
    },
    TRANSPOSE: (a, ev) => {
      if (a.length !== 1) return ERR.VALUE;
      const rows = table(ev, a[0]); if (isError(rows)) return rows;
      return array((rows[0] ?? []).map((_, j) => rows.map((row) => row[j])));
    },
    SEQUENCE: (a, ev) => {
      if (a.length < 1 || a.length > 4) return ERR.VALUE;
      const [h, w = 1, start = 1, step = 1] = a.map((x) => num(ev, x)); const bad1 = [h, w, start, step].find(bad); if (bad1) return bad1;
      if (h < 1 || w < 1 || h * w > 20000) return ERR.VALUE;
      return array(Array.from({ length: Math.floor(h) }, (_, i) => Array.from({ length: Math.floor(w) }, (_, j) => start + (i * Math.floor(w) + j) * step)));
    },
    PIVOT: (a, ev) => {
      if (a.length < 3 || a.length > 5) return ERR.VALUE;
      const rows = table(ev, a[0]); if (isError(rows)) return rows;
      const down = num(ev, a[1]), values = num(ev, a[2]), how = a[3] ? String(str(ev, a[3])).toUpperCase() : "SUM", across = a[4] ? num(ev, a[4]) : 0;
      const width = rows[0]?.length ?? 0;
      if ([down, values, across].some(bad) || down < 1 || down > width || values < 1 || values > width || across > width || !AGGREGATES[how]) return ERR.VALUE;
      const label = (v) => (v === null || v === "" ? "(blank)" : v), head = rows[0], groups = new Map(), columns = new Map();
      for (const row of rows.slice(1)) {
        if (row.every((v) => v === null)) continue;
        const r = label(row[down - 1]), c = across ? label(row[across - 1]) : how, rk = String(r).toLowerCase(), ck = String(c).toLowerCase();
        if (!groups.has(rk)) groups.set(rk, { r, cells: new Map(), all: [] });
        if (!columns.has(ck)) columns.set(ck, c);
        const g = groups.get(rk); if (!g.cells.has(ck)) g.cells.set(ck, []);
        g.cells.get(ck).push(row[values - 1]); g.all.push(row[values - 1]);
      }
      const order = (x, y) => compare(x, y), agg = (list) => AGGREGATES[how](list);
      const keys = [...columns.keys()].sort((x, y) => order(columns.get(x), columns.get(y)));
      const sorted = [...groups.values()].sort((x, y) => order(x.r, y.r));
      const out = [[head[down - 1] ?? "", ...(across ? [...keys.map((k) => columns.get(k)), "Total"] : [`${how} of ${head[values - 1] ?? ""}`])]];
      for (const g of sorted) out.push([g.r, ...keys.map((k) => (g.cells.has(k) ? agg(g.cells.get(k)) : "")), ...(across ? [agg(g.all)] : [])]);
      out.push(["Total", ...keys.map((k) => agg(sorted.flatMap((g) => g.cells.get(k) ?? []))), ...(across ? [agg(sorted.flatMap((g) => g.all))] : [])]);
      return array(out);
    },
    TEXT: take(one, 2, 2, (v, f) => asText(v, String(f ?? ""))),
    DATE: take(num, 3, 3, (y, m, d) => iso(new Date(y, m - 1, d))),
    YEAR: datePart(1), MONTH: datePart(2), DAY: datePart(3),
  }));
}
