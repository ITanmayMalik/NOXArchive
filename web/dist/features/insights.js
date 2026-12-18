import {renderSprintReports} from "./sprint-charts.js";
import { esc } from "../store.js";
import { icon } from "../icons.js";
import { insightsData } from "./insights-data.js";

/** Formats chart quantities without hiding fractional estimates. @param {number} value Current finite quantity. @returns {string} Locale-readable number. */
function number(value) { return Number.isFinite(value) ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value) : "0"; }
/** Formats a share while avoiding division by zero. @param {number} value Segment value. @param {number} total Current total. @returns {string} Percent label. */
function percent(value, total) { return `${total > 0 ? number(value / total * 100) : "0"}%`; }

function arcPath(start, end) {
  const startAngle = start * Math.PI * 2 - Math.PI / 2, endAngle = end * Math.PI * 2 - Math.PI / 2;
  const x1 = 90 + Math.cos(startAngle) * 68, y1 = 90 + Math.sin(startAngle) * 68;
  const x2 = 90 + Math.cos(endAngle) * 68, y2 = 90 + Math.sin(endAngle) * 68;
  return `M ${x1.toFixed(3)} ${y1.toFixed(3)} A 68 68 0 ${end - start > 0.5 ? 1 : 0} 1 ${x2.toFixed(3)} ${y2.toFixed(3)}`;
}

/** Draws an accessible SVG ring with equivalent visible legend text. @param {string} id Unique accessible identity. @param {Array<object>} segments Labelled series. @param {number} total Denominator. @param {string} unit Unit label. @param {string} caption Chart title. @param {number} center Center value. @param {string} centerLabel Center caption. @returns {string} Ring and labeled legend. */
function donut(id, segments, total, unit, caption, center, centerLabel) {
  if (!(total > 0)) return `<div class="insights-chart-empty"><span>${icon("insights")}</span><strong>No ${unit} to chart</strong><p>${unit === "story points" ? "Add story point estimates to your work items to see the distribution." : "Create a work item to see progress here."}</p></div>`;
  const active = segments.filter(segment => segment.value > 0);
  let offset = 0;
  const arcs = active.map((segment, index) => {
    const start = offset, end = index === active.length - 1 ? 1 : Math.min(1, offset + segment.value / total);
    offset = end;
    if (active.length === 1 || end - start >= 0.9999) {
      return `<circle class="insights-segment insights-color-${segment.index}" cx="90" cy="90" r="68" fill="none" stroke-width="23"/>`;
    }
    return `<path class="insights-segment insights-color-${segment.index}" d="${arcPath(start, end)}" fill="none" stroke-width="23"/>`;
  }).join("");
  return `<div class="insights-ring-layout"><div class="insights-ring"><svg viewBox="0 0 180 180" role="img" aria-labelledby="${id}-title ${id}-description"><title id="${id}-title">${caption}</title><desc id="${id}-description">${esc(segments.map(segment => `${segment.label}: ${number(segment.value)} ${unit}, ${percent(segment.value, total)}`).join(". "))}</desc><circle cx="90" cy="90" r="68" class="insights-ring-track" fill="none" stroke-width="23"/>${arcs}</svg><div class="insights-ring-center" aria-hidden="true"><strong>${number(center)}</strong><span>${centerLabel}</span></div></div><ul class="insights-legend">${segments.map(segment => `<li><span class="insights-legend-label"><i class="insights-swatch insights-color-${segment.index}" aria-hidden="true"></i>${esc(segment.label)}</span><strong>${number(segment.value)} <small>${unit === "story points" ? "pts" : "items"}</small></strong><span>${percent(segment.value, total)}</span></li>`).join("")}</ul></div>`;
}

/** Draws CSP-compatible stacked bars using SVG geometry rather than inline styles. @param {object} project Project totals. @param {number} maximum Shared chart maximum. @param {string} unit Current measurement. @returns {string} Accessible horizontal bar. */
function projectBar(project, maximum, unit) {
  let offset = 0;
  const segments = project.groups.filter(group => group.value > 0).map(group => {
    const width = maximum > 0 ? group.value / maximum * 100 : 0, x = offset; offset += width;
    return `<rect class="insights-bar-segment insights-color-${group.index}" x="${x}" y="0" width="${width}" height="14"/>`;
  }).join("");
  return `<svg class="insights-project-bar" viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label="${esc(project.name)}: ${esc(project.groups.map(group => `${group.label} ${number(group.value)} ${unit}`).join(", "))}"><rect class="insights-bar-backdrop" width="100" height="14"/>${segments}</svg>`;
}

/** Renders each project's status distribution against a common horizontal scale. @param {object} data Current scoped aggregates. @returns {string} Stacked graph with direct quantities and equivalent table. */
function projectChart(data) {
  const max = Math.max(0, ...data.projects.map(project => project.total));
  if (!data.projects.length) return '<div class="insights-chart-empty"><strong>No projects in this scope</strong><p>Create a project to organize your work.</p></div>';
  return `<div class="insights-project-graph">${data.projects.map(project => `<div class="insights-project-row"><div class="insights-project-label"><strong>${esc(project.name)}</strong><span>${number(project.done)} / ${number(project.total)} ${data.metric === "points" ? "pts" : "items"} done</span></div>${projectBar(project, max, data.unit)}</div>`).join("")}</div><div class="insights-inline-legend">${data.groups.map(group => `<span><i class="insights-swatch insights-color-${group.index}" aria-hidden="true"></i>${esc(group.label)}</span>`).join("")}</div>${max === 0 ? `<p class="insights-muted">No ${data.unit} recorded in this scope yet.</p>` : ""}<details class="insights-data-table"><summary>View project data</summary><div class="insights-table-scroll"><table><caption>Current ${data.unit} by project and status</caption><thead><tr><th scope="col">Project</th>${data.groups.map(group => `<th scope="col">${esc(group.label)}</th>`).join("")}<th scope="col">Total</th></tr></thead><tbody>${data.projects.map(project => `<tr><th scope="row">${esc(project.name)}</th>${data.groups.map(group => `<td>${number(project.groups.find(item => item.index === group.index)?.value || 0)}</td>`).join("")}<td>${number(project.total)}</td></tr>`).join("")}</tbody></table></div></details>`;
}

/** Renders honest current effort insights with accessible charts and project scoping. @param {object} state Current workspace records. @param {object} options Project and metric selections. @param {string} [options.projectFilter] Project identity. @param {string} [options.metric] points or items. @returns {string} Complete Insights screen markup. */
export function renderInsights(state, options = {}) {
  const data = insightsData(state, options), unitShort = data.metric === "points" ? "pts" : "items";
  const completion = [{ label: "Completed", index: 3, value: data.done }, { label: "Remaining", index: 0, value: data.remaining }];
  return `<div class="insights-page"><header class="page-heading insights-heading"><div><p class="eyebrow">Workspace overview</p><h1>Insights</h1><p>See where your team's effort stands.</p></div><div class="insights-controls"><label for="insights-project">Project<select id="insights-project"><option value="">All projects</option>${(state.projects || []).map(project => `<option value="${esc(project.id)}" ${data.projectFilter === project.id ? "selected" : ""}>${esc(project.name)}</option>`).join("")}</select></label><label for="insights-metric">Measure<select id="insights-metric"><option value="points" ${data.metric === "points" ? "selected" : ""}>Story points</option><option value="items" ${data.metric === "items" ? "selected" : ""}>Work items</option></select></label></div></header>
    <div class="insights-snapshot-note">${icon("insights")}<span>A current snapshot of your saved workspace. Estimates and status changes update these charts; sprint burndowns below use recorded story-point changes.</span></div>
    <section class="insights-stat-grid" aria-label="Current ${data.unit} totals">${[["Total scope", data.total, `${data.count} work items`], ["Completed", data.done, `${percent(data.done, data.total)} of current scope`], ["Remaining", data.remaining, "Across unfinished statuses"]].map(([label, value, detail]) => `<article class="insights-stat"><h2>${label}</h2><strong>${number(value)} <small>${unitShort}</small></strong><p>${detail}</p></article>`).join("")}</section>
    <div class="insights-charts"><section class="insights-chart-card"><header><h2>Completion</h2><p>Completed effort and work still to do</p></header>${donut("insights-completion", completion, data.total, data.unit, "Completed and remaining work", data.done, `${unitShort} done`)}</section><section class="insights-chart-card"><header><h2>Work by status</h2><p>How current scope is distributed</p></header>${donut("insights-status", data.groups, data.total, data.unit, "Work by status", data.total, `${unitShort} total`)}</section></div>
    <section class="insights-chart-card insights-project-card"><header><h2>Progress by project</h2><p>Current ${data.unit} on a shared scale</p></header>${projectChart(data)}</section><p class="insights-footnote">${data.metric === "points" ? `${data.estimatedCount} of ${data.count} work items have positive story point estimates. Unestimated work contributes 0 points.` : "Each work item contributes one unit, regardless of its estimate."} These distribution charts show current saved values.</p>${renderSprintReports(state,data.projectFilter)}</div>`;
}

