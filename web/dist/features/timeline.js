/** Date arithmetic for the project timeline. Dates are "YYYY-MM-DD" strings; positions are whole days (UTC). */
const DAY = 86_400_000;
export const ZOOMS = Object.freeze({ day: 36, week: 14, month: 4 }); // pixels per day

export const toDay = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value ? null : ms / DAY;
};
export const fromDay = (day) => new Date(day * DAY).toISOString().slice(0, 10);

/** The days an item covers, or null without dates. One date alone is a single day. */
export function span(item) {
  const start = toDay(item.start), end = toDay(item.due);
  if (start === null && end === null) return null;
  const from = start ?? end, to = end ?? start;
  return { from: Math.min(from, to), to: Math.max(from, to) };
}

const cover = (spans) => spans.length ? { from: Math.min(...spans.map((s) => s.from)), to: Math.max(...spans.map((s) => s.to)) } : null;

/** Rows in display order (each epic, then its items; then items without an epic) and the items with no dates. */
export function timelineRows(epics, tasks) {
  const dated = [], undated = [];
  for (const task of tasks) { const s = span(task); if (s) dated.push({ kind: "task", id: task.id, task, span: s }); else undated.push(task); }
  dated.sort((a, b) => a.span.from - b.span.from || a.span.to - b.span.to || String(a.task.key).localeCompare(String(b.task.key), undefined, { numeric: true }));
  const rows = [], used = new Set();
  for (const epic of epics || []) {
    const children = dated.filter((row) => row.task.epic === epic.id);
    if (!children.length) continue;
    rows.push({ kind: "epic", id: `epic:${epic.id}`, epic, span: cover(children.map((c) => c.span)) });
    for (const child of children) { used.add(child.id); rows.push(child); }
  }
  rows.push(...dated.filter((row) => !used.has(row.id)));
  return { rows, undated };
}

/** The days the chart shows: every bar and sprint with some room around, never shorter than `minimum` or longer than three years. */
export function chartRange(spans, today, minimum = 42) {
  const all = cover(spans) || { from: today, to: today };
  const from = Math.max(all.from - 7, today - 365 * 2);
  const to = Math.min(Math.max(all.to + 14, from + minimum - 1), from + 365 * 3);
  return { from, days: to - from + 1 };
}

const label = (day, options) => new Date(day * DAY).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

/** Axis labels as [{day, text}]: each day, each Monday, or the first of each month. */
export function ticks(range, zoom) {
  const out = [];
  for (let day = range.from; day < range.from + range.days; day++) {
    const date = new Date(day * DAY);
    if (zoom === "day") out.push({ day, text: label(day, date.getUTCDate() === 1 || day === range.from ? { month: "short", day: "numeric" } : { day: "numeric" }) });
    else if (zoom === "week" && date.getUTCDay() === 1) out.push({ day, text: label(day, { month: "short", day: "numeric" }) });
    else if (zoom === "month" && date.getUTCDate() === 1) out.push({ day, text: label(day, { month: "short", year: "2-digit" }) });
  }
  return out;
}

/** New dates after dragging or arrow keys. mode: "move" both, "start" or "end" one; start never passes due. */
export function shiftDates(item, mode, days) {
  const s = span(item);
  if (!s) return null;
  const from = mode === "end" ? s.from : mode === "start" ? Math.min(s.from + days, s.to) : s.from + days;
  const to = mode === "start" ? s.to : mode === "end" ? Math.max(s.to + days, s.from) : s.to + days;
  return { start: fromDay(from), due: fromDay(to) };
}
