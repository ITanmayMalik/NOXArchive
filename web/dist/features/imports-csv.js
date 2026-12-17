export const IMPORT_TASK_LIMIT = 500;
const MAX_CELL = 65_536;
const MAX_COLUMNS = 128;
const statusNames = new Map([
  ["notstarted", "Not started"], ["todo", "Not started"], ["open", "Not started"], ["backlog", "Not started"], ["new", "Not started"],
  ["inprogress", "In progress"], ["doing", "In progress"], ["started", "In progress"],
  ["inreview", "In review"], ["review", "In review"], ["reviewing", "In review"],
  ["done", "Done"], ["complete", "Done"], ["completed", "Done"], ["closed", "Done"], ["resolved", "Done"],
]);

/**
 * Parses bounded CSV records, including quoted commas, escaped quotes and multiline cells.
 * @param {string} text Decoded CSV file.
 * @returns {{rows:Array<Array<string>>,overflow:number}} Header plus up to 500 nonblank task records and an explicit overflow count.
 */
export function csvRecords(text) {
  const rows = []; let row = [], field = "", quoted = false, closed = false, overflow = 0;
  /** Adds a field while preventing pathological column counts. */
  function fieldDone() { if (row.length >= MAX_COLUMNS) throw Error("CSV has more than 128 columns."); row.push(field); field = ""; closed = false; }
  /** Retains a bounded record and counts every additional nonblank record. */
  function rowDone() {
    fieldDone();
    if (row.some((value) => value.trim())) { if (rows.length <= IMPORT_TASK_LIMIT) rows.push(row); else overflow++; }
    row = [];
  }
  /** Appends one cell character within the parser's memory limit. @param {string} value Cell characters. */
  function append(value) { if (field.length + value.length > MAX_CELL) throw Error("A CSV cell exceeds 65,536 characters."); field += value; }
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { append('"'); index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else if (char === "\r") { append("\n"); if (text[index + 1] === "\n") index++; }
      else append(char);
    } else if (char === ",") fieldDone();
    else if (char === "\r" || char === "\n") { rowDone(); if (char === "\r" && text[index + 1] === "\n") index++; }
    else if (char === '"') {
      if (closed || field.trim()) throw Error("CSV contains an unexpected quote. Use standard quoted CSV fields.");
      field = ""; quoted = true;
    } else if (closed) { if (char !== " " && char !== "\t") throw Error("CSV contains text after a closing quote."); }
    else append(char);
  }
  if (quoted) throw Error("CSV has an unclosed quoted field.");
  if (field || row.length || closed) rowDone();
  return { rows, overflow };
}

/**
 * Resolves Jira-style column aliases and validates each task independently.
 * @param {string} text Decoded CSV file.
 * @param {string} sourceName Name used in actionable failure messages.
 * @returns {{tasks:Array<object>,failures:Array<{name:string,reason:string}>}} Valid tasks and explicit file/record failures.
 */
export function parseTaskCsv(text, sourceName = "CSV file") {
  const tasks = [], failures = [];
  try {
    const { rows, overflow } = csvRecords(String(text).replace(/^\uFEFF/, ""));
    if (!rows.length) throw Error("CSV contains no header or task records.");
    const headers = rows[0].map((value) => value.trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
    /** Finds the first supported alias in the header. @param {...string} aliases Accepted field names. @returns {number} Column index or -1. */
    function column(...aliases) { for (const alias of aliases) { const index = headers.indexOf(alias); if (index >= 0) return index; } return -1; }
    const titleColumn = column("summary", "title", "task", "taskname", "name");
    if (titleColumn < 0) throw Error("CSV requires a Summary or Title column.");
    for (const header of headers.filter(Boolean)) if (headers.filter((value) => value === header).length > 1) throw Error("CSV has duplicate column names. Use one column for each field.");
    const statusColumn = column("status", "workflowstatus"), pointsColumn = column("storypoints", "storypointestimate", "customfieldstorypoints", "customfieldstorypointestimate", "points", "estimate"), assigneeColumn = column("assignee", "assignedto", "assigneename");
    rows.slice(1).forEach((record, index) => {
      try {
        if (record.length > headers.length) throw Error("Record has more fields than the header.");
        const title = (record[titleColumn] || "").trim().replace(/[\r\n]+/g, " ");
        if (!title || title.length > 180) throw Error("Summary must contain 1 to 180 characters.");
        const inputStatus = (record[statusColumn] || "").trim();
        const status = inputStatus ? statusNames.get(inputStatus.toLowerCase().replace(/[\s_-]+/g, "")) : "Not started";
        if (!status) throw Error(`Unsupported status “${inputStatus.slice(0, 80)}”. Use To Do, In Progress, In Review or Done.`);
        const pointText = (record[pointsColumn] || "").trim();
        const points = pointText === "" ? 0 : Number(pointText);
        if ((pointText && !/^\d+(?:\.0+)?$/.test(pointText)) || !Number.isSafeInteger(points) || points < 0 || points > 999) throw Error("Story points must be a whole number from 0 to 999.");
        const assignee = (record[assigneeColumn] || "").trim();
        if (assignee.length > 120) throw Error("Assignee exceeds 120 characters.");
        tasks.push({ title, status, points, ...(assignee ? { assignee } : {}) });
      } catch (error) { failures.push({ name: `${sourceName} (record ${index + 2})`, reason: error.message }); }
    });
    if (overflow) failures.push({ name: sourceName, reason: `${overflow} additional records were not imported. Each CSV supports at most ${IMPORT_TASK_LIMIT} task records.` });
    if (rows.length === 1) failures.push({ name: sourceName, reason: "CSV contains a header but no task records." });
  } catch (error) { failures.push({ name: sourceName, reason: error.message || "CSV could not be parsed." }); }
  return { tasks, failures };
}
