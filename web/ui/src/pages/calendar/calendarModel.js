// Pure calendar helpers for the React calendar. Date math and iCal rules stay in the legacy framework-free modules.
import { calendarDate, validCalendarDay } from "../../../../dist/features/project-calendar.js";

export { calendarDate, calendarDays, validCalendarDay } from "../../../../dist/features/project-calendar.js";

const YEAR_MIN = 1900;
const YEAR_MAX = 9999;

const parse = (day) => new Date(`${day}T12:00:00`);
const inRange = (date) => date.getFullYear() >= YEAR_MIN && date.getFullYear() <= YEAR_MAX;

/** Moves an ISO day by a number of days, staying put when the move leaves the supported years. */
export function shiftDay(day, delta) {
  const date = parse(day);
  date.setDate(date.getDate() + delta);
  return inRange(date) ? calendarDate(date) : day;
}

/** Moves an ISO day by whole months, clamping to the destination month length. */
export function shiftMonth(day, delta) {
  const date = parse(day);
  const dayOfMonth = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + delta);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(dayOfMonth, last));
  return inRange(date) ? calendarDate(date) : day;
}

export const monthOf = (day) => day.slice(0, 7);
export const monthLabel = (day) => parse(day).toLocaleDateString(undefined, { month: "long", year: "numeric" });
export const fullDate = (day) => parse(day).toLocaleDateString(undefined, { dateStyle: "full" });
export const shortDate = (day) => parse(day).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export const REPEAT_OPTIONS = [
  ["", "Does not repeat"],
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
];

/** Computes the next local ISO day for a recurring task when completed. */
export function nextRecurringDue(due, repeat) {
  if (!validCalendarDay(due)) return "";
  if (repeat === "daily") return shiftDay(due, 1);
  if (repeat === "weekly") return shiftDay(due, 7);
  if (repeat === "monthly") return shiftMonth(due, 1);
  return "";
}

/** Returns the browser's active IANA timezone so dates anchor to local days. */
export function localTimezoneLabel() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
  } catch {
    return "Local time";
  }
}

/** Collects one project's dated work items and sprints, plus a count of undated work. */
export function projectSchedule(state, projectId) {
  return {
    tasks: state.tasks.filter((task) => task.project === projectId && validCalendarDay(task.due)),
    sprints: (state.sprints || []).filter(
      (sprint) =>
        sprint.project === projectId &&
        validCalendarDay(sprint.start) &&
        validCalendarDay(sprint.end) &&
        sprint.start <= sprint.end,
    ),
    undated: state.tasks.filter((task) => task.project === projectId && !validCalendarDay(task.due)).length,
  };
}

/** Maps each visible grid day to the work due on it and the sprints spanning it (inclusive ends). */
export function groupByDay(days, schedule) {
  const map = new Map(days.map((day) => [day, { tasks: [], sprints: [] }]));
  for (const task of schedule.tasks) map.get(task.due)?.tasks.push(task);
  for (const sprint of schedule.sprints) {
    for (const day of days) if (day >= sprint.start && day <= sprint.end) map.get(day).sprints.push(sprint);
  }
  return map;
}

/** Returns the items for one day, for the agenda panel. */
export function dayItems(schedule, day) {
  return {
    tasks: schedule.tasks.filter((task) => task.due === day),
    sprints: schedule.sprints.filter((sprint) => sprint.start <= day && sprint.end >= day),
  };
}

/** Maps a navigation key to the destination day (Monday-first weeks), or null for other keys. */
export function navigateDay(day, key) {
  const weekday = (parse(day).getDay() + 6) % 7;
  switch (key) {
    case "ArrowLeft": return shiftDay(day, -1);
    case "ArrowRight": return shiftDay(day, 1);
    case "ArrowUp": return shiftDay(day, -7);
    case "ArrowDown": return shiftDay(day, 7);
    case "Home": return shiftDay(day, -weekday);
    case "End": return shiftDay(day, 6 - weekday);
    case "PageUp": return shiftMonth(day, -1);
    case "PageDown": return shiftMonth(day, 1);
    default: return null;
  }
}
