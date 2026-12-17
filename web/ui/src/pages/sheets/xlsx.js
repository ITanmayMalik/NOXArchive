// Reading and writing Excel (.xlsx) files: a zip of XML. Values, formulas, tabs, merged cells, column widths, frozen
// panes and the common cell styles travel both ways. Charts, filters and colour rules do not.
import { DOC_FONTS } from "../../../../dist/features/document-fonts.js";
import { colName, colIndex, createEvaluator, displayText, isError, isFormula, renameSheetRefs, SHEET_ROWS, MAX_COLS, MAX_TEXT } from "./formula.js";
import { emptyData, usedBounds, fromNote, DEFAULT_COL_WIDTH, sidesOf } from "./model.js";
import { toWorkbook, uniqueName, MAX_TABS } from "./workbook.js";

const MAX_UNPACKED = 60_000_000;
const encoder = new TextEncoder(), decoder = new TextDecoder();

// ---------- zip ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A zip holding the files uncompressed. @param {Record<string,string>} files */
export function zip(files) {
  const parts = [], central = []; let offset = 0;
  const head = (size, fill) => { const b = new Uint8Array(size), v = new DataView(b.buffer); fill((at, n) => v.setUint16(at, n, true), (at, n) => v.setUint32(at, n, true)); return b; };
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path), data = encoder.encode(text), crc = crc32(data);
    const local = head(30, (u16, u32) => { u32(0, 0x04034b50); u16(4, 20); u16(6, 0x800); u16(12, 0x21); u32(14, crc); u32(18, data.length); u32(22, data.length); u16(26, name.length); });
    central.push(head(46, (u16, u32) => { u32(0, 0x02014b50); u16(4, 20); u16(6, 20); u16(8, 0x800); u16(14, 0x21); u32(16, crc); u32(20, data.length); u32(24, data.length); u16(28, name.length); u32(42, offset); }), name);
    parts.push(local, name, data); offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0), count = central.length / 2;
  const end = head(22, (u16, u32) => { u32(0, 0x06054b50); u16(8, count); u16(10, count); u32(12, size); u32(16, offset); });
  const out = new Uint8Array(offset + size + 22); let at = 0;
  for (const p of [...parts, ...central, end]) { out.set(p, at); at += p.length; }
  return out;
}

async function inflate(bytes, limit) {
  if (typeof DecompressionStream !== "function") throw Error("This browser cannot open Excel files. Use a current browser.");
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), chunks = []; let total = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > limit) { await reader.cancel(); throw Error("The file is too large when unpacked."); } chunks.push(value); }
  const out = new Uint8Array(total); let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
/** The text files inside a zip. */
export async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), bad = () => Error("This is not a readable Excel file.");
  let end = bytes.length - 22; while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw bad();
  const files = {}; let at = view.getUint32(end + 16, true), total = 0;
  for (let i = 0, n = view.getUint16(end + 10, true); i < n; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw bad();
    const method = view.getUint16(at + 10, true), packed = view.getUint32(at + 20, true), nameLen = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!/\.(xml|rels)$/i.test(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true), raw = bytes.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw bad();
    const data = method === 0 ? raw : await inflate(raw, MAX_UNPACKED - total);
    total += data.length; files[name] = decoder.decode(data);
  }
  return files;
}

// ---------- xml ----------
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (s) => s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (all, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? all));
const escape = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, (c) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[c]};`);
/** Every <tag> element: its attributes and inner text. Enough for the flat lists a workbook is made of. */
const elements = (xml, tag) => [...String(xml).matchAll(new RegExp(`<(?:\\w+:)?${tag}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, "g"))]
  .map((m) => ({ a: Object.fromEntries([...(m[1] ?? "").matchAll(/([\w:]+)="([^"]*)"/g)].map((x) => [x[1], unescape(x[2])])), inner: m[2] ?? "" }));
const textOf = (xml) => elements(xml, "t").map((t) => unescape(t.inner)).join("");

// ---------- reading ----------
const BUILTIN = { 1: "int", 2: "num", 3: "int", 4: "num", 9: "pct", 10: "pct", 11: "sci", 14: "mdy", 15: "long", 16: "long", 17: "long", 22: "mdy" };
function formatOf(code) {
  const c = code.replace(/"[^"]*"|\[[^\]]*\]/g, (m) => (/[€£$]/.test(m) ? m.replace(/[^€£$]/g, "") : ""));
  if (/[yd]/i.test(c)) return /mmm/i.test(c) ? "long" : /^y/i.test(c) ? "date" : "mdy";
  if (c.includes("%")) return "pct";
  if (c.includes("€")) return "eur"; if (c.includes("£")) return "gbp"; if (c.includes("$")) return "cur";
  if (/E\+/i.test(c)) return "sci";
  return c.includes("#,##0") || c.includes("0.00") ? (c.includes(".") ? "num" : "int") : null;
}
/** The cell settings for each entry of the workbook's style table. */
/** Size and family of an imported font, when the sheet offers them. */
function fontOf(xml) {
  const size = Math.round(Number(/<sz val="([\d.]+)"/.exec(xml)?.[1])), name = /<(?:name|rFont) val="([^"]+)"/.exec(xml)?.[1];
  const font = DOC_FONTS.find((f) => f.label === name && f.id !== "sans");
  return { ...(size >= 5 && size <= 75 && size !== 11 ? { fs: size } : {}), ...(font ? { ff: font.id } : {}) };
}

function readStyles(xml = "") {
  const section = (name) => elements(xml, name)[0]?.inner ?? "";
  const codes = Object.fromEntries(elements(section("numFmts"), "numFmt").map((n) => [n.a.numFmtId, n.a.formatCode]));
  const fonts = elements(section("fonts"), "font").map((f) => ({ ...(/<b\b(?![^>]*val="(0|false)")/.test(f.inner) ? { b: 1 } : {}), ...(/<i\b/.test(f.inner) ? { i: 1 } : {}), ...(/<u\b/.test(f.inner) ? { u: 1 } : {}), ...(/<strike\b/.test(f.inner) ? { s: 1 } : {}), ...fontOf(f.inner) }));
  const borders = elements(section("borders"), "border").map((border) => {
    let sides = "", thick = false, colour = null;
    for (const [s, name] of [["t", "top"], ["r", "right"], ["b", "bottom"], ["l", "left"]]) {
      const edge = elements(border.inner, name)[0]; if (!edge?.a.style || edge.a.style === "none") continue;
      sides += s; thick ||= ["medium", "thick", "double"].includes(edge.a.style);
      const rgb = elements(edge.inner, "color")[0]?.a.rgb; if (rgb && !/000000$/.test(rgb)) colour = `#${rgb.slice(-6).toLowerCase()}`;
    }
    return sides ? { bs: sides, ...(thick ? { bw: 2 } : {}), ...(colour ? { bc: colour } : {}) } : {};
  });
  return elements(section("cellXfs"), "xf").map((x) => {
    const id = Number(x.a.numFmtId) || 0, n = codes[id] ? formatOf(codes[id]) : BUILTIN[id], align = elements(x.inner, "alignment")[0]?.a;
    const a = { left: "l", center: "c", right: "r" }[align?.horizontal];
    // Decimal places that differ from the usual two travel with the format.
    const places = codes[id] ? /0\.(0+)/.exec(codes[id])?.[1].length ?? 0 : id === 9 ? 0 : 2;
    const d = ["num", "cur", "eur", "gbp", "pct"].includes(n) && places !== 2 ? { d: places } : {};
    return { ...fonts[Number(x.a.fontId) || 0], ...d, ...(n ? { n } : {}), ...(a ? { a } : {}), ...(align?.wrapText === "1" ? { w: 1 } : {}), ...borders[Number(x.a.borderId) || 0] };
  });
}
const position = (ref) => { const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref ?? ""); return m ? [Number(m[2]) - 1, colIndex(m[1])] : null; };
const rectOf = (ref) => { const [a, b] = String(ref).split(":"), x = position(a), y = position(b ?? a); return x && y ? { r1: x[0], c1: x[1], r2: y[0], c2: y[1] } : null; };
const isoDay = (serial) => new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 864e5).toISOString().slice(0, 10);

function readSheet(xml, strings, styles) {
  const data = emptyData(), rows = [], fmt = {}, shared = new Map(); let dropped = 0;
  for (const cell of elements(elements(xml, "sheetData")[0]?.inner ?? "", "c")) {
    const at = position(cell.a.r); if (!at) continue;
    const [r, c] = at; if (r >= SHEET_ROWS || c >= MAX_COLS) { dropped++; continue; }
    const style = styles[Number(cell.a.s)] ?? {}, v = elements(cell.inner, "v")[0], f = elements(cell.inner, "f")[0];
    let value = v ? unescape(v.inner) : "";
    if (cell.a.t === "s") value = strings[Number(value)] ?? "";
    else if (cell.a.t === "b") value = value === "1" ? "TRUE" : "FALSE";
    else if (cell.a.t === "inlineStr") value = textOf(cell.inner);
    else if (!cell.a.t && value !== "" && ["date", "mdy", "long"].includes(style.n)) value = isoDay(Number(value));
    if (f) {
      let formula = unescape(f.inner).replace(/_xlfn\.(_xlws\.)?/g, "");
      if (f.a.t === "shared" && formula) shared.set(f.a.si, { formula, r, c });
      else if (f.a.t === "shared" && shared.has(f.a.si)) { const from = shared.get(f.a.si); formula = shiftFormula(from.formula, r - from.r, c - from.c); }
      if (formula) value = `=${formula}`;
    }
    if (value !== "") { while (rows.length <= r) rows.push([]); while (rows[r].length < c) rows[r].push(""); rows[r][c] = value.slice(0, MAX_TEXT); }
    if (Object.keys(style).length) fmt[`${r},${c}`] = style;
  }
  const widths = {}, hidCols = [];
  for (const col of elements(xml, "col")) for (let c = Number(col.a.min) - 1; c < Math.min(Number(col.a.max), MAX_COLS); c++) {
    if (col.a.hidden === "1") hidCols.push(c); else if (col.a.width && col.a.customWidth === "1") widths[c] = Math.round(Number(col.a.width) * 7 + 5);
  }
  const hidRows = elements(elements(xml, "sheetData")[0]?.inner ?? "", "row").filter((r) => r.a.hidden === "1").map((r) => Number(r.a.r) - 1);
  const pane = elements(xml, "pane").find((p) => p.a.state === "frozen")?.a, frozenRows = Number(pane?.ySplit) || 0, frozenCols = Number(pane?.xSplit) || 0;
  const merges = elements(xml, "mergeCell").map((m) => rectOf(m.a.ref)).filter(Boolean);
  // Through fromNote so everything read from the file is bounded like any other stored sheet.
  return { data: fromNote({ rows, sheet: { ...data, rows: undefined, fmt, widths, merges, hidRows, hidCols, frozenRows, frozenCols, frozen: frozenRows > 0 } }), dropped };
}
/** Moves the relative references of a formula Excel shared across cells. */
const shiftFormula = (formula, dr, dc) => formula.replace(/"[^"]*"|(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(!])/g, (all, fixC, col, fixR, row) => (col === undefined ? all : `${fixC}${fixC ? col : colName(colIndex(col) + dc)}${fixR}${fixR ? row : Number(row) + dr}`));

/** @returns {Promise<{rows:string[][], sheet:object, dropped:number}>} the stored form of a note's sheet */
export async function readXlsx(bytes) {
  const files = await unzip(bytes);
  const book = files["xl/workbook.xml"]; if (!book) throw Error("This is not a readable Excel file.");
  const targets = Object.fromEntries(elements(files["xl/_rels/workbook.xml.rels"], "Relationship").map((r) => [r.a.Id, r.a.Target.replace(/^\/?(xl\/)?/, "xl/")]));
  const strings = elements(files["xl/sharedStrings.xml"] ?? "", "si").map((s) => textOf(s.inner.replace(/<rPh[\s\S]*?<\/rPh>/g, "")));
  const styles = readStyles(files["xl/styles.xml"]), tabs = []; let dropped = 0;
  for (const s of elements(book, "sheet").slice(0, MAX_TABS)) {
    const xml = files[targets[s.a["r:id"]]]; if (!xml) continue;
    const read = readSheet(xml, strings, styles); dropped += read.dropped;
    tabs.push({ id: tabs.length ? crypto.randomUUID() : "first", name: uniqueName(tabs, s.a.name), data: read.data });
  }
  if (!tabs.length) throw Error("The workbook has no sheets.");
  for (const n of elements(book, "definedName")) {
    const m = /^(?:'((?:[^']|'')+)'|([^'!]+))!(.+)$/.exec(unescape(n.inner)); if (!m || n.a.name.startsWith("_xlnm")) continue;
    const tab = tabs.find((t) => t.name === (m[1]?.replace(/''/g, "'") ?? m[2])), rect = rectOf(m[3]);
    if (tab && rect) tab.data = { ...tab.data, names: [...tab.data.names, { name: n.a.name, ...rect }] };
  }
  return { ...toWorkbook(tabs), dropped };
}

// ---------- writing ----------
const CODES = { num: "#,##0.00", int: "#,##0", cur: '"$"#,##0.00', eur: '"€"#,##0.00', gbp: '"£"#,##0.00', pct: "0.00%", sci: "0.00E+00", date: "yyyy-mm-dd", mdy: "m/d/yyyy", long: "mmm d, yyyy" };
const FILLS = { red: "FFF8CECC", green: "FFD5E8D4", blue: "FFDAE8FC", yellow: "FFFFF2CC", purple: "FFE1D5E7", gray: "FFEDEDED" };
const argb = (named, v) => named[v] ?? `FF${v.slice(1).toUpperCase()}`;
const INKS = { red: "FFC62828", green: "FF1B7F3B", blue: "FF1565C0", yellow: "FF8A6100", purple: "FF6A3FB5", gray: "FF666A70" };
// Excel has these under a prefix or not at all, so their results are written as values.
const VALUES_ONLY = /\b(PIVOT|FILTER|UNIQUE|SORT|SEQUENCE|XLOOKUP|TEXTJOIN)\s*\(/i;

function styleBook() {
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const numFmts = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], seen = new Map();
  const borders = ["<border/>"];
  const borderOf = (f) => {
    const sides = sidesOf(f); if (!sides) return 0;
    const edge = (name, s) => (sides.includes(s) ? `<${name} style="${f.bw === 2 ? "medium" : "thin"}">${f.bc ? `<color rgb="FF${f.bc.slice(1).toUpperCase()}"/>` : ""}</${name}>` : `<${name}/>`);
    return indexIn(borders, `<border>${edge("left", "l")}${edge("right", "r")}${edge("top", "t")}${edge("bottom", "b")}</border>`);
  };
  const indexIn = (list, xml) => { const i = list.indexOf(xml); return i < 0 ? list.push(xml) - 1 : i; };
  return {
    of(f) {
      if (!f) return 0;
      const key = JSON.stringify([f.b, f.i, f.u, f.s, f.fg, f.bg, f.n, f.d, f.a, f.w, sidesOf(f), f.bw, f.bc, f.ff, f.fs]);
      if (seen.has(key)) return seen.get(key);
      const font = indexIn(fonts, `<font>${f.b ? "<b/>" : ""}${f.i ? "<i/>" : ""}${f.u ? "<u/>" : ""}${f.s ? "<strike/>" : ""}<sz val="${f.fs || 11}"/>${f.fg ? `<color rgb="${argb(INKS, f.fg)}"/>` : ""}<name val="${DOC_FONTS.find((x) => x.id === f.ff)?.label ?? "Calibri"}"/></font>`);
      const fill = f.bg ? indexIn(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(FILLS, f.bg)}"/></patternFill></fill>`) : 0;
      let code = f.n ? CODES[f.n] : null;
      if (f.d !== undefined && !["date", "mdy", "long"].includes(f.n)) code = (code ?? "0").replace(/\.0+/, "").replace(/0(?=%|E|$)/, f.d ? `0.${"0".repeat(f.d)}` : "0");
      let num = 0;
      if (code) { num = numFmts.indexOf(code); if (num < 0) num = numFmts.push(code) - 1; num += 164; }
      const align = f.a || f.w ? `<alignment${f.a ? ` horizontal="${{ l: "left", c: "center", r: "right" }[f.a]}"` : ""}${f.w ? ' wrapText="1" vertical="top"' : ""}/>` : "";
      seen.set(key, xfs.push(`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${borderOf(f)}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1">${align}</xf>`) - 1);
      return seen.get(key);
    },
    xml: () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + `<numFmts count="${numFmts.length}">${numFmts.map((c, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escape(c)}"/>`).join("")}</numFmts>`
      + `<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills>`
      + `<borders count="${borders.length}">${borders.join("")}</borders>`
      + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs></styleSheet>`,
  };
}

function writeSheet(data, renamed, ev, styles) {
  const used = usedBounds(data), spill = ev.spillBounds(), cells = new Map();
  let rMax = Math.max(used.rMax, spill.rMax); const cMax = Math.max(used.cMax, spill.cMax);
  const fmtRows = new Map();
  for (const key of Object.keys(data.fmt)) { const [r, c] = key.split(",").map(Number); if (!fmtRows.has(r)) fmtRows.set(r, []); fmtRows.get(r).push(c); rMax = Math.max(rMax, r); }
  for (let r = 0; r <= rMax; r++) {
    const cols = new Set(fmtRows.get(r) ?? []); for (let c = 0; c <= cMax; c++) if (data.rows[r]?.[c] || ev.spilled(r, c)) cols.add(c);
    for (const c of [...cols].sort((a, b) => a - b)) {
      const raw = data.rows[r]?.[c] ?? "", f = data.fmt[`${r},${c}`], s = styles.of(f), ref = `${colName(c)}${r + 1}`, attrs = `r="${ref}"${s ? ` s="${s}"` : ""}`;
      const v = raw || ev.spilled(r, c) ? ev.value(r, c) : null;
      const formula = isFormula(raw) && !VALUES_ONLY.test(raw) ? `<f>${escape(renamed(raw).slice(1))}</f>` : "";
      const day = ["date", "mdy", "long"].includes(f?.n) && typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) ? (Date.parse(`${v}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5 : null;
      let xml;
      if (v === null) xml = `<c ${attrs}/>`;
      else if (day !== null) xml = `<c ${attrs}>${formula}<v>${day}</v></c>`;
      else if (typeof v === "number") xml = `<c ${attrs}>${formula}<v>${v}</v></c>`;
      else if (typeof v === "boolean") xml = `<c ${attrs} t="b">${formula}<v>${v ? 1 : 0}</v></c>`;
      else if (isError(v)) xml = `<c ${attrs} t="e">${formula}<v>${escape(v.code)}</v></c>`;
      else if (formula) xml = `<c ${attrs} t="str">${formula}<v>${escape(v)}</v></c>`;
      else xml = `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${escape(displayText(v))}</t></is></c>`;
      if (!cells.has(r)) cells.set(r, []); cells.get(r).push(xml);
    }
  }
  const hiddenRows = new Set(data.hidRows ?? []);
  const rows = [...new Set([...cells.keys(), ...hiddenRows])].sort((a, b) => a - b).map((r) => `<row r="${r + 1}"${hiddenRows.has(r) ? ' hidden="1"' : ""}>${(cells.get(r) ?? []).join("")}</row>`).join("");
  const cols = [...new Set([...Object.keys(data.widths).map(Number), ...(data.hidCols ?? [])])].sort((a, b) => a - b)
    .map((c) => `<col min="${c + 1}" max="${c + 1}" width="${(((data.widths[c] ?? DEFAULT_COL_WIDTH) - 5) / 7).toFixed(2)}" customWidth="1"${data.hidCols?.includes(c) ? ' hidden="1"' : ""}/>`).join("");
  const { frozenRows: y = 0, frozenCols: x = 0 } = data;
  const pane = x || y ? `<pane${x ? ` xSplit="${x}"` : ""}${y ? ` ySplit="${y}"` : ""} topLeftCell="${colName(x)}${y + 1}" state="frozen"/>` : "";
  const merges = data.merges?.length ? `<mergeCells count="${data.merges.length}">${data.merges.map((g) => `<mergeCell ref="${colName(g.c1)}${g.r1 + 1}:${colName(g.c2)}${g.r2 + 1}"/>`).join("")}</mergeCells>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>`
    + `${cols ? `<cols>${cols}</cols>` : ""}<sheetData>${rows}</sheetData>${merges}</worksheet>`;
}

/** @param {{name:string, data:object}[]} tabs @returns {Uint8Array} */
export function writeXlsx(tabs) {
  const styles = styleBook(), book = tabs.map((t) => ({ name: t.name, rows: t.data.rows, names: t.data.names }));
  // Excel tab names: at most 31 characters and none of : \ / ? * [ ]
  const names = tabs.reduce((out, t) => [...out, { name: uniqueName(out, t.name.replace(/[:\\/?*[\]]/g, " ").slice(0, 31)) }], []).map((t) => t.name);
  // Formulas follow a tab whose name had to change.
  const renamed = (raw) => tabs.reduce((text, t, i) => (t.name === names[i] ? text : renameSheetRefs(text, t.name, names[i])), raw);
  const sheets = tabs.map((t, i) => writeSheet(t.data, renamed, createEvaluator(t.data.rows, { sheets: book, self: i }), styles));
  const quoted = (n) => `'${n.replace(/'/g, "''")}'`;
  const defined = tabs.flatMap((t, i) => (t.data.names ?? []).map((n) => `<definedName name="${escape(n.name)}">${escape(quoted(names[i]))}!$${colName(n.c1)}$${n.r1 + 1}:$${colName(n.c2)}$${n.r2 + 1}</definedName>`)).join("");
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return zip({
    "[Content_Types].xml": `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${escape(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${defined ? `<definedNames>${defined}</definedNames>` : ""}</workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": styles.xml(),
    ...Object.fromEntries(sheets.map((xml, i) => [`xl/worksheets/sheet${i + 1}.xml`, xml])),
  });
}
