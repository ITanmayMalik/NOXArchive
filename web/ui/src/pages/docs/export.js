import { rowsToCsv } from "./import.js";
const safeName = (t) => String(t || "document").replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0, 50) || "document";
export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const exportText = (title, text) => download(`${safeName(title)}.txt`, text, "text/plain;charset=utf-8");
export const exportCsv = (title, rows) => download(`${safeName(title)}.csv`, rowsToCsv(rows), "text/csv;charset=utf-8");
/** @param {string} safeHtml Output of sanitizeDocumentHtml only. */
export function exportHtml(title, safeHtml) {
  const esc = String(title).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  download(`${safeName(title)}.html`, `<!doctype html><meta charset="utf-8"><title>${esc}</title><body style="font:16px/1.6 system-ui;max-width:48rem;margin:2rem auto;padding:0 1rem">${safeHtml}</body>`, "text/html;charset=utf-8");
}
