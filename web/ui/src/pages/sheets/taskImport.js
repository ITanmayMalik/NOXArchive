// CSV to workspace tasks with a user-adjustable column mapping. Parsing and per-field validation are the legacy helpers
// (csvRecords, parseTaskCsv in dist/features/imports-csv.js); this module only maps columns and checks the due date.
import { csvRecords, parseTaskCsv, IMPORT_TASK_LIMIT } from "../../../../dist/features/imports-csv.js";

import { baseStatus } from "../../../../dist/features/workflow.js";
import { cleanValues } from "../../../../dist/features/custom-fields.js";

export const TASK_FIELDS = [["title", "Title", true], ["status", "Status"], ["points", "Points"], ["assignee", "Assignee"], ["due", "Due date"]];
const ALIASES = {
  title: ["summary", "title", "task", "taskname", "name"],
  status: ["status", "workflowstatus"],
  points: ["storypoints", "storypointestimate", "customfieldstorypoints", "customfieldstorypointestimate", "points", "estimate"],
  assignee: ["assignee", "assignedto", "assigneename", "owner"],
  due: ["due", "duedate", "dueon", "deadline", "targetdate"],
};
const norm = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]/g, "");

/** Parses a CSV with the legacy bounded parser. @returns {{header:string[], records:string[][], overflow:number}} Throws a readable Error when malformed. */
export function readTable(text) {
  const { rows, overflow } = csvRecords(String(text).replace(/^﻿/, ""));
  if (rows.length < 2) throw Error(rows.length ? "The CSV has a header but no records." : "The CSV is empty.");
  return { header: rows[0].map((h) => h.trim()), records: rows.slice(1), overflow };
}
/** Best-effort column mapping from header names; -1 means "not mapped". */
export function guessMapping(header, fields = []) {
  const keys = header.map(norm), out = {};
  // custom fields match on their exact name, ignoring case
  const names = header.map((h) => String(h).trim().toLowerCase());
  for (const field of fields) out[`field:${field.id}`] = names.indexOf(field.name.toLowerCase());
  for (const [field, names] of Object.entries(ALIASES)) { let at = -1; for (const n of names) { at = keys.indexOf(n); if (at >= 0) break; } out[field] = at; }
  return out;
}
const csvQuote = (s) => `"${String(s).replace(/"/g, '""')}"`;
/** Accepts YYYY-MM-DD (optionally followed by a time). @returns {string|null} normalised date, "" when blank, null when invalid. */
export function normaliseDue(text) {
  const s = String(text ?? "").trim(); if (!s) return "";
  const m = /^(\d{4})[-/](\d{2})[-/](\d{2})(?:[T ].*)?$/.exec(s); if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])], t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
/** Maps every record. @returns {Array<{line:number, task?:object, error?:string}>} */
export function mapRecords(records, mapping, name = "CSV", fields = [], statuses = []) {
  const cell = (rec, field) => (mapping[field] >= 0 ? rec[mapping[field]] ?? "" : "");
  return records.map((rec, i) => {
    const line = i + 2, due = normaliseDue(cell(rec, "due"));
    // the project's own status names win over the built-in aliases
    const word = cell(rec, "status").replace(/^'(?=[=+@\-\t\r])/, "").trim().toLowerCase();
    const own = statuses.find((s) => s.name.toLowerCase() === word);
    const value = (f) => (f === "status" && own ? baseStatus(own) : cell(rec, f));
    const text = `title,status,points,assignee\n${["title", "status", "points", "assignee"].map((f) => csvQuote(value(f))).join(",")}`;
    const { tasks, failures } = parseTaskCsv(text, name);
    if (!tasks.length) return { line, error: failures[0]?.reason || "Could not be imported." };
    if (due === null) return { line, error: "Due date must be YYYY-MM-DD." };
    let custom;
    const used = fields.filter((field) => mapping[`field:${field.id}`] >= 0);
    try {
      // exports prefix formula-like text with an apostrophe; take it back off
      if (used.length) custom = cleanValues(used, Object.fromEntries(used.map((field) => [field.id, cell(rec, `field:${field.id}`).replace(/^'(?=[=+@\-\t\r])/, "")])));
    } catch (error) { return { line, error: error.message }; }
    return { line, task: { ...tasks[0], ...(due ? { due } : {}), ...(custom ? { fields: custom } : {}), ...(own ? { stage: own.id } : {}) } };
  });
}
export { IMPORT_TASK_LIMIT };
