import { statuses } from "../store.js";

/** Reads a valid nonnegative finite estimate, treating missing or invalid values as unestimated. @param {object} task Work item. @returns {number} Current story points. */
export function taskPoints(task) { const value = Number(task.points); return Number.isFinite(value) && value > 0 ? value : 0; }

/** Aggregates a current scope without manufacturing historical work events. @param {Array<object>} tasks Scoped work items. @param {string} metric Points or items. @returns {object} Counts, effort and exact status buckets. */
function aggregate(tasks, metric) {
  const groups = [...statuses, "Other status"].map((label, index) => ({ label, index, value: 0, count: 0, points: 0 }));
  for (const task of tasks) {
    const group = groups[statuses.indexOf(task.status) < 0 ? 4 : statuses.indexOf(task.status)];
    group.count++; group.points += taskPoints(task); group.value += metric === "items" ? 1 : taskPoints(task);
  }
  const total = groups.reduce((sum, group) => sum + group.value, 0), done = groups[3].value;
  return { total, done, remaining: total - done, count: tasks.length, estimatedCount: tasks.filter(task => taskPoints(task) > 0).length, groups: groups.filter(group => group.index < 4 || group.count), percent: total > 0 ? done / total * 100 : 0 };
}

/** Builds all chart series from the same project-filtered snapshot. @param {object} state Current browser workspace. @param {object} options Selected project and metric. @param {string} [options.projectFilter] Project identity or all projects. @param {string} [options.metric] points (default) or items. @returns {object} Accessible chart values and per-project series. */
export function insightsData(state, { projectFilter = "", metric = "points" } = {}) {
  metric = metric === "items" ? "items" : "points";
  const tasks = (state.tasks || []).filter(task => !projectFilter || task.project === projectFilter);
  const projects = (state.projects || []).filter(project => !projectFilter || project.id === projectFilter).map(project => ({ id: project.id, name: project.name, ...aggregate(tasks.filter(task => task.project === project.id), metric) }));
  const known = new Set((state.projects || []).map(project => project.id));
  const unassigned = tasks.filter(task => !known.has(task.project));
  if (unassigned.length) projects.push({ id: "", name: "Unavailable project", ...aggregate(unassigned, metric) });
  return { ...aggregate(tasks, metric), projects, metric, projectFilter, unit: metric === "items" ? "work items" : "story points" };
}
