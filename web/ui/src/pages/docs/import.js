// Import pipeline: every file is checked against the plan's storage limits BEFORE it is read.
import { csvRecords, parseTaskCsv } from "../../../../dist/features/imports-csv.js";
import { decodeImportText, docxDocumentBytes, docxPlainText } from "../../../../dist/features/imports-docx.js";
import { htmlImportText } from "../../../../dist/features/imports.js";
import { sanitizeDocumentHtml, plainDocumentHtml } from "../../../../dist/features/documents-sanitize.js";
import { checkUpload } from "./storage-limits.js";

export { TITLE_MAX } from "./library.js";
import { TITLE_MAX } from "./library.js";
export const IMPORT_FILE_MAX = 20;
export const ACCEPT = ".docx,.xlsx,.txt,.md,.markdown,.csv,.html,.htm";
const TEXT_LIMIT = 8_000_000;
const KINDS = { docx: "word", xlsx: "excel", txt: "text", md: "text", markdown: "text", html: "html", htm: "html", csv: "csv" };

export const extensionOf = (name) => (String(name).includes(".") ? String(name).split(".").at(-1).toLowerCase() : "");
export const titleFromName = (name) => String(name).replace(/\.[^.]+$/, "").trim().slice(0, TITLE_MAX) || "Imported document";

/** Pre-read screening: type, per-file cap and running total. Nothing is read here. @returns {{accepted:Array<{file:File,kind:string}>, failures:Array<{name:string,reason:string}>}} */
export function inspectFiles(files, plan, usage) {
  const accepted = [], failures = []; let running = usage;
  [...files].forEach((file, i) => {
    const name = String(file.name || "Unnamed file");
    if (i >= IMPORT_FILE_MAX) return failures.push({ name, reason: `Only ${IMPORT_FILE_MAX} files can be imported at once.` });
    const kind = KINDS[extensionOf(name)];
    if (!kind) return failures.push({ name, reason: "Unsupported type. Use Word (.docx), Excel (.xlsx), text, Markdown, HTML or CSV." });
    const verdict = checkUpload(plan, running, file.size);
    if (!verdict.ok) return failures.push({ name, reason: verdict.reason });
    running += file.size; accepted.push({ file, kind });
  });
  return { accepted, failures };
}

const bytesOf = async (file) => new Uint8Array(await file.arrayBuffer());
function checkedText(body) {
  if (!body.trim()) throw Error("The file has no importable text.");
  if (body.includes("\0")) throw Error("The file contains binary data, not text.");
  if (body.length > TEXT_LIMIT) throw Error("The text exceeds the 8 MB document limit. Split it into smaller documents.");
  return body;
}

/** Reads one pre-screened document file. @returns {Promise<{type:"doc",title,body,html?}|{type:"csv",title,text}>} */
export async function readFile({ file, kind }) {
  const title = titleFromName(file.name), bytes = await bytesOf(file);
  if (kind === "excel") { const { rows, sheet, dropped } = await (await import("../sheets/xlsx.js")).readXlsx(bytes); return { type: "sheet", title, rows, sheet, dropped }; }
  if (kind === "csv") return { type: "csv", title, name: file.name, text: decodeImportText(bytes) };
  if (kind === "word") return { type: "doc", title, body: checkedText(docxPlainText(decodeImportText(await docxDocumentBytes(bytes)))) };
  const text = decodeImportText(bytes);
  if (kind === "html") {
    const body = checkedText(htmlImportText(text));
    return { type: "doc", title, body, html: sanitizeDocumentHtml(text) };
  }
  return { type: "doc", title, body: checkedText(text), html: plainDocumentHtml(text) };
}

// SHEETS HOOK: sheets use the NOX Sheets CSV parser (5,000 rows x 100 columns) instead of the 500-record task parser.
import { parseDelimited } from "../sheets/csv.js";
/** Parsed CSV rows for a sheet document (bounded: 5,000 rows, 100 columns, 5,000 characters per cell). */
export function sheetFromCsv(text) {
  const { rows, overflowRows } = parseDelimited(String(text).replace(/^﻿/, ""));
  if (!rows.length) throw Error("The CSV is empty.");
  return { rows, overflow: overflowRows };
}
export { parseTaskCsv };

/** Serialises rows as RFC 4180 CSV. */
export function rowsToCsv(rows) {
  return rows.map((r) => r.map((c) => (/[",\r\n]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\r\n");
}
