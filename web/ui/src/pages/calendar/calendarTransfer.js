// iCal import/export for the React calendar, using the framework-free legacy parser and planner.
import { calendarChanges, exportCalendar, parseCalendar } from "../../../../dist/features/calendar-ical.js";
import { ensureTaskKeys } from "../../../../dist/features/task-movement.js";
import { update } from "../../core/workspace.js";

// Per-file limit from the free plan. Plan-aware limits live in legacy plans.js, which pulls in cloud account code.
export const IMPORT_LIMIT_BYTES = 1_000_000;

/** Reads and validates a .ics file. Throws a user-facing Error when the file is unusable. */
export async function readCalendarFile(file) {
  if (file.size > IMPORT_LIMIT_BYTES) throw Error("Calendar exceeds your per-file import limit.");
  return parseCalendar(await file.text(), IMPORT_LIMIT_BYTES);
}

/** Describes what an import would do, without changing the workspace. */
export function previewImport(state, projectId, events) {
  return calendarChanges(state, projectId, events).counts;
}

/** Saves reviewed events as one atomic workspace update and returns the outcome counts. */
export function applyImport(projectId, events) {
  let counts = null;
  update((draft) => {
    const latest = calendarChanges(draft, projectId, events);
    draft.tasks = latest.tasks;
    ensureTaskKeys(draft);
    counts = latest.counts;
  });
  return counts;
}

/** Downloads the project's due work and sprints as an RFC 5545 snapshot. */
export function downloadCalendar(state, projectId) {
  const data = exportCalendar(state, projectId);
  const url = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "NOX-Archive-calendar.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
