// Framework-free insight aggregation and sprint burndown math, reused unchanged from the legacy app.
export { insightsData } from "../../../../dist/features/insights-data.js";
export { sprintBurndown } from "../../../../dist/features/sprint-history.js";

/** Formats chart quantities without hiding fractional estimates. */
export const number = (value) =>
  Number.isFinite(value) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) : "0";

/** Formats a share while avoiding division by zero. */
export const percent = (value, total) => `${total > 0 ? number((value / total) * 100) : "0"}%`;

/** Human unit labels shared by the charts. */
export const shortUnit = (unit) => (unit === "story points" ? "pts" : "items");
