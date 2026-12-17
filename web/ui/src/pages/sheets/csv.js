// Delimited text (CSV for files, TSV for the clipboard). Lenient on read, strict about formula injection on write.
import { SHEET_ROWS, MAX_COLS, MAX_TEXT } from "./formula.js";

/**
 * Parses RFC 4180 style text. Never throws: an unclosed quote swallows the rest of the field. Output is bounded.
 * @returns {{rows:string[][], overflowRows:number, truncated:boolean}} truncated is true when columns or cell text were clipped.
 */
export function parseDelimited(text, delim = ",", { maxRows = SHEET_ROWS, maxCols = MAX_COLS } = {}) {
  const rows = []; let row = [], field = "", quoted = false, overflowRows = 0, truncated = false, started = false;
  const pushField = () => {
    if (field.length > MAX_TEXT) { field = field.slice(0, MAX_TEXT); truncated = true; }
    if (row.length < maxCols) row.push(field); else truncated = true;
    field = ""; started = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some((v) => v !== "")) { if (rows.length < maxRows) rows.push(row); else overflowRows++; } else if (rows.length < maxRows) rows.push(row);
    row = [];
  };
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { if (field.length <= MAX_TEXT) field += '"'; i++; } else quoted = false; }
      else if (field.length <= MAX_TEXT) field += ch;
    } else if (ch === '"' && !started) { quoted = true; started = true; }
    else if (ch === delim) pushField();
    else if (ch === "\n" || ch === "\r") { pushRow(); if (ch === "\r" && s[i + 1] === "\n") i++; }
    else { started = true; if (field.length <= MAX_TEXT) field += ch; }
  }
  if (field !== "" || row.length || started) pushRow();
  while (rows.length && rows[rows.length - 1].every((v) => v === "")) rows.pop();
  return { rows, overflowRows, truncated };
}

/** Characters that make spreadsheet apps treat a text cell as a formula. */
const DANGEROUS = /^[=+\-@\t\r]/;
/** Escapes one exported value: text starting with = + - @ gets a leading apostrophe; real numbers pass through untouched. */
export function safeCsvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = String(value);
  return DANGEROUS.test(text) ? `'${text}` : text;
}
const quote = (text, delim) => (text.includes('"') || text.includes(delim) || /[\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** Serialises already-computed values as CSV with formula-injection escaping. @param {Array<Array<unknown>>} values */
export function toCsv(values) { return values.map((r) => r.map((v) => quote(safeCsvCell(v), ",")).join(",")).join("\r\n"); }
/** Serialises raw cell text as clipboard TSV (no escaping of leading characters: the clipboard stays exact). */
export function toTsv(rows) { return rows.map((r) => r.map((v) => quote(String(v ?? ""), "\t")).join("\t")).join("\n"); }
