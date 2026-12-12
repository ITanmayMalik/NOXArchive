import { parseTaskCsv, IMPORT_TASK_LIMIT } from "./imports-csv.js";
import { boundedStream, decodeImportText, docxDocumentBytes, docxPlainText } from "./imports-docx.js";
export { parseTaskCsv } from "./imports-csv.js";
export const IMPORT_FILE_LIMIT = 20;
export const IMPORT_INPUT_LIMIT = 8 * 1024 * 1024;
export const IMPORT_NOTE_LIMIT = 8_000_000;
const textExtensions = new Set(["txt", "md", "markdown", "html", "htm"]);

/**
 * Converts inert HTML into plain text without attaching its elements or resources to the live document.
 * @param {string} html Untrusted HTML file content.
 * @param {Document} owner Browser document supplying an inert template parser.
 * @returns {string} Visible plain text without active markup.
 */
export function htmlImportText(html, owner = document) {
  const template = owner.createElement("template"); template.innerHTML = html;
  const ignored = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "HEAD", "TITLE", "LINK", "META", "BASE", "IMG", "VIDEO", "AUDIO", "INPUT", "BUTTON"]);
  const blocks = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE", "HEADER", "FOOTER", "TR"]);
  const pieces = [];
  /** Extracts readable text while retaining structural line boundaries. @param {Node} node Inert source node. */
  function visit(node) {
    if (node.nodeType === 3) { pieces.push(node.textContent); return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toUpperCase();
    if (ignored.has(tag) || node.hasAttribute("hidden")) return;
    if (tag === "BR") { pieces.push("\n"); return; }
    if (blocks.has(tag) || tag === "LI") pieces.push("\n");
    if (tag === "LI") pieces.push("• ");
    for (const child of node.childNodes) visit(child);
    if (blocks.has(tag) || tag === "LI") pieces.push("\n");
    if (["TD", "TH"].includes(tag)) pieces.push("\t");
  }
  for (const node of template.content.childNodes) visit(node);
  return pieces.join("").replace(/^\n+|\n+$/g, "");
}

/**
 * Reads immutable browser File bytes within the declared and actual input limits.
 * @param {File} file User-selected or dropped file.
 * @returns {Promise<Uint8Array>} Bounded file bytes.
 */
async function fileBytes(file,limit=IMPORT_INPUT_LIMIT) {
  if (!Number.isFinite(file.size) || file.size <= 0) throw Error("File is empty or its size is unavailable.");
  if (file.size > IMPORT_INPUT_LIMIT) throw Error("File exceeds eight MiB. Split or export a smaller file.");
  if(file.size>limit)throw Error(`This plan allows ${limit/1_000_000} MB per imported file.`);
  if (typeof file.stream === "function") return boundedStream(file.stream(), Math.min(limit,IMPORT_INPUT_LIMIT));
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > IMPORT_INPUT_LIMIT) throw Error("File exceeds eight MiB.");
  if(bytes.byteLength>limit)throw Error(`This plan allows ${limit/1_000_000} MB per imported file.`);
  return bytes;
}

/**
 * Validates one complete note body without silently clipping source content.
 * @param {string} body Imported body.
 * @returns {string} Original accepted body.
 */
function noteBody(body,limit=IMPORT_NOTE_LIMIT) {
  if (!body.trim()) throw Error("File contains no importable note text.");
  if (body.includes("\0")) throw Error("File contains binary data rather than supported note text.");
  if (new TextEncoder().encode(body).byteLength > limit) throw Error(`Note exceeds the ${limit/1_000_000} MB note limit. Split it into smaller documents.`);
  return body;
}

/**
 * Imports files sequentially with bounded memory and actionable partial-file/record failures.
 * HTML and Word become plain note bodies; no uploaded markup is emitted as executable HTML.
 * @param {Iterable<File>|FileList} files User-selected or dropped files.
 * @param {Function} onProgress Receives one-based file index, processed-file total and filename before each read.
 * @returns {Promise<{notes:Array<object>,tasks:Array<object>,failures:Array<{name:string,reason:string}>}>} Parsed data and explicit failures.
 */
export async function readImportFiles(files, onProgress = () => {},limits={}) {
  const input = Array.from(files || []), notes = [], tasks = [], failures = [];
  for (let index = IMPORT_FILE_LIMIT; index < input.length; index++) failures.push({ name: input[index].name || "Additional file", reason: `Only ${IMPORT_FILE_LIMIT} files can be imported at once. This file was not read.` });
  const selected = input.slice(0, IMPORT_FILE_LIMIT);
  for (let index = 0; index < selected.length; index++) {
    const file = selected[index], sourceName = String(file.name || "Unnamed file");
    onProgress(index + 1, selected.length, sourceName);
    try {
      const extension = sourceName.includes(".") ? sourceName.split(".").at(-1).toLowerCase() : "";
      if (![...textExtensions, "csv", "docx"].includes(extension)) throw Error("Unsupported file type. Use TXT, Markdown, HTML, DOCX or task CSV.");
      const bytes = await fileBytes(file,limits.maxFileBytes??IMPORT_INPUT_LIMIT);
      if (extension === "csv") {
        const result = parseTaskCsv(decodeImportText(bytes), sourceName);
        const remaining = Math.max(0, IMPORT_TASK_LIMIT - tasks.length);
        tasks.push(...result.tasks.slice(0, remaining).map((task) => ({ ...task, sourceName }))); failures.push(...result.failures);
        if (result.tasks.length > remaining) failures.push({ name: sourceName, reason: `${result.tasks.length - remaining} valid records were not imported because this import has reached its ${IMPORT_TASK_LIMIT}-task limit.` });
      } else {
        let body;
        if (extension === "docx") body = docxPlainText(decodeImportText(await docxDocumentBytes(bytes)));
        else { const text = decodeImportText(bytes); body = ["html", "htm"].includes(extension) ? htmlImportText(text) : text; }
        notes.push({ sourceName, body: noteBody(body,limits.maxNoteBytes??IMPORT_NOTE_LIMIT) });
      }
    } catch (error) { failures.push({ name: sourceName, reason: error.message || "File could not be imported." }); }
  }
  return { notes, tasks, failures };
}
