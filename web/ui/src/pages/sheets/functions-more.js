// A second set of spreadsheet functions, built from the same coercion helpers as the first.
export const MORE_DOCS = [
  ["AVEDEV", "number1, …", "Average distance from the mean"], ["DEVSQ", "number1, …", "Sum of squared distances from the mean"], ["HARMEAN", "number1, …", "Harmonic mean"],
  ["TRIMMEAN", "range, percent", "Mean without the extremes"], ["MAXA", "value1, …", "Largest, counting true as 1"], ["MINA", "value1, …", "Smallest, counting true as 1"],
  ["COUNTUNIQUE", "value1, …", "Counts different values"], ["CORREL", "range1, range2", "Correlation of two ranges"], ["COVAR", "range1, range2", "Covariance of two ranges"],
  ["SLOPE", "known_y, known_x", "Slope of the best fit line"], ["INTERCEPT", "known_y, known_x", "Where the best fit line starts"], ["RSQ", "known_y, known_x", "How well a line fits"],
  ["FORECAST", "x, known_y, known_x", "Predicts from a straight line"],
  ["MROUND", "number, multiple", "Rounds to the nearest multiple"], ["EVEN", "number", "Rounds up to an even number"], ["ODD", "number", "Rounds up to an odd number"],
  ["SQRTPI", "number", "Square root of number times pi"], ["PERMUT", "n, k", "Number of ordered picks"], ["FACTDOUBLE", "number", "Every second factorial"],
  ["MULTINOMIAL", "number1, …", "Ways to split into groups"], ["BASE", "number, radix, [length]", "A number in another base"], ["DECIMAL", "text, radix", "Reads a number in another base"],
  ["ROMAN", "number", "Roman numerals"], ["ARABIC", "text", "Roman numerals to a number"], ["SINH", "number", "Hyperbolic sine"], ["COSH", "number", "Hyperbolic cosine"],
  ["TANH", "number", "Hyperbolic tangent"], ["ASINH", "number", "Inverse hyperbolic sine"], ["ACOSH", "number", "Inverse hyperbolic cosine"], ["ATANH", "number", "Inverse hyperbolic tangent"],
  ["ATAN2", "x, y", "Angle of a point"], ["COT", "angle", "Cotangent"], ["SEC", "angle", "Secant"], ["CSC", "angle", "Cosecant"],
  ["TRUE", "", "The value TRUE"], ["FALSE", "", "The value FALSE"], ["ISLOGICAL", "value", "True for TRUE or FALSE"], ["ISNONTEXT", "value", "True unless it is text"],
  ["ISERR", "value", "True for an error other than #N/A"], ["N", "value", "The value as a number"], ["T", "value", "The value if it is text"],
  ["CLEAN", "text", "Removes hidden characters"], ["FIXED", "number, [decimals]", "A number as text"], ["DOLLAR", "number, [decimals]", "A number as money"],
  ["TEXTBEFORE", "text, mark", "Text before a mark"], ["TEXTAFTER", "text, mark", "Text after a mark"], ["REVERSE", "text", "Text backwards"],
  ["UNICHAR", "code", "Character for a code"], ["UNICODE", "text", "Code of the first character"], ["ENCODEURL", "text", "Text made safe for a link"],
  ["SPLIT", "text, separator", "Splits text into cells"], ["FLATTEN", "range", "Everything in one column"], ["TAKE", "range, rows", "The first rows, or the last if negative"],
  ["VSTACK", "range1, …", "Ranges on top of each other"], ["HSTACK", "range1, …", "Ranges side by side"], ["ADDRESS", "row, column", "The address of a cell"],
  ["TIME", "hour, minute, [second]", "Builds a time"], ["HOUR", "time", "Hour of a time"], ["MINUTE", "time", "Minute of a time"], ["SECOND", "time", "Second of a time"],
  ["DATEVALUE", "text", "Day number of a date"], ["WEEKNUM", "date", "Week of the year"], ["ISOWEEKNUM", "date", "ISO week of the year"],
  ["NETWORKDAYS", "start, end, [holidays]", "Working days between two dates"], ["WORKDAY", "start, days, [holidays]", "Date after a number of working days"], ["YEARFRAC", "start, end", "Part of a year between dates"],
  ["SLN", "cost, salvage, life", "Straight line depreciation"], ["SYD", "cost, salvage, life, period", "Sum of years depreciation"], ["DB", "cost, salvage, life, period", "Declining balance depreciation"],
  ["IPMT", "rate, period, periods, present", "Interest part of a payment"], ["PPMT", "rate, period, periods, present", "Principal part of a payment"],
  ["IRR", "range, [guess]", "Internal rate of return"], ["RATE", "periods, payment, present, [future]", "Interest rate of a loan"],
];

/** Builds the second set of implementations. */
export function buildMore({ ERR, isError, isRange, one, num, str, take, nums, flat, table, array, rangeArg, finite, toDate, numeric }) {
  const sum = (n) => n.reduce((a, b) => a + b, 0), mean = (n) => sum(n) / n.length, whole = Math.trunc;
  const stat = (fn) => (a, ev) => nums(a, ev, (n) => (n.length ? fn(n) : ERR.DIV0));
  const math = (fn) => take(num, 1, 1, (x) => { const y = fn(x); return Number.isFinite(y) ? y : ERR.VALUE; });
  const kind = (test) => (a, ev) => (a.length === 1 ? test(one(ev, a[0])) : ERR.VALUE);
  const text = (fn) => take(str, 1, 1, fn);
  const args = (a, ev, min, max, convert = num) => { if (a.length < min || a.length > max) return ERR.VALUE; const v = a.map((x) => convert(ev, x)); return v.find(isError) ?? v; };
  const run = (min, max, fn, convert) => (a, ev) => { const v = args(a, ev, min, max, convert); return Array.isArray(v) ? fn(...v) : v; };
  const factorial = (n) => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
  /** Two ranges read in step, keeping only the places where both hold numbers. */
  const pairs = (first, second, ev, fn) => {
    const g = rangeArg(ev, first), h = rangeArg(ev, second); if (isError(g)) return g; if (isError(h)) return h;
    const x = flat(g), y = flat(h); if (x.length !== y.length) return ERR.NA;
    const keep = x.map((v, i) => [v, y[i]]).filter(([a, b]) => typeof a === "number" && typeof b === "number");
    if (keep.length < 2) return ERR.DIV0;
    const mx = mean(keep.map((p) => p[0])), my = mean(keep.map((p) => p[1]));
    let xy = 0, xx = 0, yy = 0; for (const [a, b] of keep) { xy += (a - mx) * (b - my); xx += (a - mx) ** 2; yy += (b - my) ** 2; }
    return fn({ n: keep.length, mx, my, xy, xx, yy });
  };
  const two = (fn) => (a, ev) => (a.length === 2 ? pairs(a[0], a[1], ev, fn) : ERR.VALUE);
  const ratio = (top, bottom) => (bottom ? finite(top / bottom) : ERR.DIV0);
  const extreme = (pick) => (a, ev) => {
    const out = [];
    for (const node of a) { const v = ev(node), list = isRange(v) ? flat(v) : [v]; for (const x of list) { if (isError(x)) return x; if (x !== null) out.push(typeof x === "boolean" ? Number(x) : typeof x === "number" ? x : 0); } }
    return out.length ? out.reduce((p, q) => pick(p, q)) : 0;
  };
  const every = (a, ev) => { const out = []; for (const node of a) { const rows = table(ev, node); if (isError(rows)) return rows; out.push(...rows.flat()); } return out; };
  const ROMANS = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  const DAY = 86400000, pad = (n) => String(n).padStart(2, "0"), iso = (d) => d.toISOString().slice(0, 10);
  const date = (v) => (v === null ? null : toDate(v)) || ERR.VALUE;
  const clock = (part) => text((t) => { const m = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t); return m ? Number(m[part] ?? 0) : ERR.VALUE; });
  const weekend = (d) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
  const holidays = (node, ev) => { if (!node) return new Set(); const g = rangeArg(ev, node); return new Set(flat(g).map((v) => v !== null && toDate(v)).filter(Boolean).map(iso)); };
  const money = (decimals, symbol) => (a, ev) => {
    const v = args(a, ev, 1, 2); if (!Array.isArray(v)) return v;
    const [x, d = decimals] = v, places = Math.max(0, Math.min(10, whole(d)));
    return `${x < 0 ? "-" : ""}${symbol}${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places })}`;
  };
  const payment = (r, n, pv) => (r === 0 ? -pv / n : (-r * pv * (1 + r) ** n) / ((1 + r) ** n - 1));
  const loanPart = (interest) => run(4, 4, (r, period, n, pv) => {
    if (period < 1 || period > n) return ERR.VALUE;
    const pmt = payment(r, n, pv), k = period - 1, balance = r === 0 ? pv + pmt * k : pv * (1 + r) ** k + (pmt * ((1 + r) ** k - 1)) / r;
    return finite(interest ? -balance * r : pmt + balance * r);
  });
  /** The rate where a value that falls as the rate grows crosses zero. */
  const solve = (f, guess) => {
    let r = guess;
    for (let i = 0; i < 60; i++) { const y = f(r), slope = (f(r + 1e-6) - y) / 1e-6; if (!slope || !Number.isFinite(slope)) break; const next = r - y / slope; if (!Number.isFinite(next) || next <= -1) break; if (Math.abs(next - r) < 1e-10) return next; r = next; }
    return ERR.VALUE;
  };

  return {
    AVEDEV: stat((n) => mean(n.map((x) => Math.abs(x - mean(n))))),
    DEVSQ: stat((n) => finite(sum(n.map((x) => (x - mean(n)) ** 2)))),
    HARMEAN: stat((n) => (n.every((x) => x > 0) ? n.length / sum(n.map((x) => 1 / x)) : ERR.VALUE)),
    TRIMMEAN: (a, ev) => {
      if (a.length !== 2) return ERR.VALUE;
      const p = num(ev, a[1]); if (isError(p)) return p; if (p < 0 || p >= 1) return ERR.VALUE;
      return nums(a.slice(0, 1), ev, (n) => { n.sort((x, y) => x - y); const cut = Math.floor((n.length * p) / 2); const kept = n.slice(cut, n.length - cut); return kept.length ? mean(kept) : ERR.DIV0; });
    },
    MAXA: extreme(Math.max), MINA: extreme(Math.min),
    COUNTUNIQUE: (a, ev) => { const all = every(a, ev); return isError(all) ? all : new Set(all.filter((v) => v !== null && v !== "").map((v) => `${typeof v}:${v}`)).size; },
    CORREL: two((s) => ratio(s.xy, Math.sqrt(s.xx * s.yy))), COVAR: two((s) => s.xy / s.n),
    SLOPE: two((s) => ratio(s.xy, s.yy)), INTERCEPT: two((s) => (s.yy ? s.mx - (s.xy / s.yy) * s.my : ERR.DIV0)), RSQ: two((s) => ratio(s.xy ** 2, s.xx * s.yy)),
    FORECAST: (a, ev) => { if (a.length !== 3) return ERR.VALUE; const x = num(ev, a[0]); if (isError(x)) return x; return pairs(a[1], a[2], ev, (s) => (s.yy ? s.mx + (s.xy / s.yy) * (x - s.my) : ERR.DIV0)); },
    MROUND: run(2, 2, (x, m) => (m === 0 ? 0 : x * m < 0 ? ERR.VALUE : finite(Number((Math.round(Number((x / m).toPrecision(12))) * m).toPrecision(12))))),
    EVEN: math((x) => Math.sign(x) * Math.ceil(Math.abs(x) / 2) * 2),
    ODD: math((x) => (x < 0 ? -1 : 1) * (Math.ceil((Math.abs(x) - 1) / 2) * 2 + 1)),
    SQRTPI: math((x) => Math.sqrt(x * Math.PI)),
    PERMUT: run(2, 2, (n, k) => { n = whole(n); k = whole(k); if (k < 0 || n < k || k > 170) return ERR.VALUE; let p = 1; for (let i = 0; i < k; i++) p *= n - i; return finite(p); }),
    FACTDOUBLE: run(1, 1, (n) => { n = whole(n); if (n < 0 || n > 300) return ERR.VALUE; let f = 1; for (let i = n; i > 1; i -= 2) f *= i; return finite(f); }),
    MULTINOMIAL: stat((n) => { const v = n.map(whole); return v.every((x) => x >= 0) && sum(v) <= 170 ? finite(Math.round(factorial(sum(v)) / v.reduce((p, x) => p * factorial(x), 1))) : ERR.VALUE; }),
    BASE: run(2, 3, (n, radix, length = 0) => (n < 0 || radix < 2 || radix > 36 || length > 255 ? ERR.VALUE : whole(n).toString(whole(radix)).toUpperCase().padStart(whole(length), "0"))),
    DECIMAL: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const t = str(ev, a[0]), radix = num(ev, a[1]); if (isError(t)) return t; if (isError(radix)) return radix; if (radix < 2 || radix > 36 || !t) return ERR.VALUE; let out = 0; for (const ch of t.toLowerCase()) { const d = parseInt(ch, whole(radix)); if (Number.isNaN(d)) return ERR.VALUE; out = out * whole(radix) + d; } return finite(out); },
    ROMAN: run(1, 1, (n) => { n = whole(n); if (n < 0 || n > 3999) return ERR.VALUE; let out = ""; for (const [value, mark] of ROMANS) while (n >= value) { out += mark; n -= value; } return out; }),
    ARABIC: text((t) => { let rest = t.trim().toUpperCase(), out = 0; for (const [value, mark] of ROMANS) while (rest.startsWith(mark)) { out += value; rest = rest.slice(mark.length); } return rest ? ERR.VALUE : out; }),
    SINH: math(Math.sinh), COSH: math(Math.cosh), TANH: math(Math.tanh), ASINH: math(Math.asinh), ACOSH: math(Math.acosh), ATANH: math(Math.atanh),
    ATAN2: run(2, 2, (x, y) => (x === 0 && y === 0 ? ERR.DIV0 : Math.atan2(y, x))),
    COT: math((x) => 1 / Math.tan(x)), SEC: math((x) => 1 / Math.cos(x)), CSC: math((x) => 1 / Math.sin(x)),
    TRUE: (a) => (a.length ? ERR.VALUE : true), FALSE: (a) => (a.length ? ERR.VALUE : false),
    ISLOGICAL: kind((v) => typeof v === "boolean"), ISNONTEXT: kind((v) => typeof v !== "string"), ISERR: kind((v) => isError(v) && v !== ERR.NA),
    N: kind((v) => (isError(v) ? v : typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : 0)), T: kind((v) => (isError(v) ? v : typeof v === "string" ? v : "")),
    CLEAN: text((t) => [...t].filter((ch) => ch.codePointAt(0) >= 32).join("")),
    FIXED: money(2, ""), DOLLAR: money(2, "$"),
    TEXTBEFORE: take(str, 2, 2, (t, mark) => { const i = mark ? t.indexOf(mark) : -1; return i < 0 ? ERR.NA : t.slice(0, i); }),
    TEXTAFTER: take(str, 2, 2, (t, mark) => { const i = mark ? t.indexOf(mark) : -1; return i < 0 ? ERR.NA : t.slice(i + mark.length); }),
    REVERSE: text((t) => [...t].reverse().join("")),
    UNICHAR: run(1, 1, (n) => (n >= 1 && n <= 0x10ffff ? String.fromCodePoint(whole(n)) : ERR.VALUE)),
    UNICODE: text((t) => (t ? t.codePointAt(0) : ERR.VALUE)),
    ENCODEURL: text((t) => { try { return encodeURIComponent(t); } catch { return ERR.VALUE; } }),
    SPLIT: take(str, 2, 2, (t, sep) => (sep ? array([t.split(sep).slice(0, 200)]) : ERR.VALUE)),
    FLATTEN: (a, ev) => { const all = every(a, ev); if (isError(all)) return all; const kept = all.filter((v) => v !== null); return kept.length ? array(kept.map((v) => [v])) : ERR.NA; },
    TAKE: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const rows = table(ev, a[0]), n = num(ev, a[1]); if (isError(rows)) return rows; if (isError(n)) return n; const out = n < 0 ? rows.slice(whole(n)) : rows.slice(0, whole(n)); return out.length ? array(out) : ERR.NA; },
    VSTACK: (a, ev) => { const out = []; for (const node of a) { const rows = table(ev, node); if (isError(rows)) return rows; out.push(...rows); } if (!out.length) return ERR.VALUE; const width = Math.max(...out.map((r) => r.length)); return array(out.map((r) => [...r, ...Array(width - r.length).fill("")])); },
    HSTACK: (a, ev) => { const parts = []; for (const node of a) { const rows = table(ev, node); if (isError(rows)) return rows; parts.push(rows); } if (!parts.length) return ERR.VALUE; const height = Math.max(...parts.map((p) => p.length)); return array(Array.from({ length: height }, (_, i) => parts.flatMap((p) => p[i] ?? Array(p[0]?.length ?? 1).fill("")))); },
    ADDRESS: run(2, 2, (row, col) => { row = whole(row); col = whole(col); if (row < 1 || col < 1 || col > 18278) return ERR.VALUE; let name = ""; for (let c = col; c > 0; c = Math.floor((c - 1) / 26)) name = String.fromCharCode(65 + ((c - 1) % 26)) + name; return `$${name}$${row}`; }),
    TIME: run(2, 3, (h, m, s = 0) => { const total = whole(h) * 3600 + whole(m) * 60 + whole(s); if (total < 0) return ERR.VALUE; const t = total % 86400; return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}${t % 60 ? `:${pad(t % 60)}` : ""}`; }),
    HOUR: clock(1), MINUTE: clock(2), SECOND: clock(3),
    DATEVALUE: kind((v) => { if (isError(v)) return v; const d = date(v); return isError(d) ? d : Math.round((d.getTime() - Date.UTC(1899, 11, 30)) / DAY); }),
    WEEKNUM: kind((v) => { if (isError(v)) return v; const d = date(v); if (isError(d)) return d; const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.floor(((d - first) / DAY + first.getUTCDay()) / 7) + 1; }),
    ISOWEEKNUM: kind((v) => { if (isError(v)) return v; const d = date(v); if (isError(d)) return d; const thu = new Date(d.getTime() + (3 - ((d.getUTCDay() + 6) % 7)) * DAY); return Math.floor((thu - Date.UTC(thu.getUTCFullYear(), 0, 1)) / DAY / 7) + 1; }),
    NETWORKDAYS: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const s = date(one(ev, a[0])), e = date(one(ev, a[1])); if (isError(s)) return s; if (isError(e)) return e;
      const [from, to, sign] = s <= e ? [s, e, 1] : [e, s, -1]; if ((to - from) / DAY > 40000) return ERR.VALUE;
      const off = holidays(a[2], ev); let days = 0;
      for (let t = from.getTime(); t <= to.getTime(); t += DAY) { const d = new Date(t); if (!weekend(d) && !off.has(iso(d))) days++; }
      return days * sign;
    },
    WORKDAY: (a, ev) => {
      if (a.length < 2 || a.length > 3) return ERR.VALUE;
      const s = date(one(ev, a[0])), n = num(ev, a[1]); if (isError(s)) return s; if (isError(n)) return n; if (Math.abs(n) > 20000) return ERR.VALUE;
      const off = holidays(a[2], ev), step = n < 0 ? -DAY : DAY; let t = s.getTime(), left = Math.abs(whole(n));
      while (left > 0) { t += step; const d = new Date(t); if (!weekend(d) && !off.has(iso(d))) left--; }
      return iso(new Date(t));
    },
    YEARFRAC: (a, ev) => { if (a.length !== 2) return ERR.VALUE; const s = date(one(ev, a[0])), e = date(one(ev, a[1])); if (isError(s)) return s; if (isError(e)) return e; return Math.abs(e - s) / DAY / 365.25; },
    SLN: run(3, 3, (cost, salvage, life) => ratio(cost - salvage, life)),
    SYD: run(4, 4, (cost, salvage, life, period) => (period < 1 || period > life ? ERR.VALUE : ratio((cost - salvage) * (life - period + 1) * 2, life * (life + 1)))),
    DB: run(4, 4, (cost, salvage, life, period) => {
      if (cost <= 0 || salvage < 0 || life <= 0 || period < 1 || period > life) return ERR.VALUE;
      const rate = Math.round((1 - (salvage / cost) ** (1 / life)) * 1000) / 1000;
      return finite(cost * rate * (1 - rate) ** (whole(period) - 1));
    }),
    IPMT: loanPart(true), PPMT: loanPart(false),
    IRR: (a, ev) => {
      if (a.length < 1 || a.length > 2) return ERR.VALUE;
      const guess = a[1] ? num(ev, a[1]) : 0.1; if (isError(guess)) return guess;
      return nums(a.slice(0, 1), ev, (flows) => (flows.some((x) => x > 0) && flows.some((x) => x < 0) ? solve((r) => sum(flows.map((x, i) => x / (1 + r) ** i)), guess) : ERR.VALUE));
    },
    RATE: run(3, 4, (n, pmt, pv, fv = 0) => solve((r) => (Math.abs(r) < 1e-9 ? pv + pmt * n + fv : pv * (1 + r) ** n + (pmt * ((1 + r) ** n - 1)) / r + fv), 0.1)),
  };
}
