import { CardDetails, peopleOn } from "./TaskDetails.jsx";
// 1:1 JSX conversions of the legacy work.js / task-*.js / work-bulk-actions.js template output (same classes, ids, data attributes).
import { useEffect, useMemo, useRef, useState } from "react";
import { statuses, totals, projectAssignees, normalizeAssignee, initials } from "../../../../dist/store.js";
import { epicOf, nestTasks, taskTotals } from "../../../../dist/features/work-classification.js";
import { sortWorkTasks } from "../../../../dist/features/work-sorting.js";
import { isClosedSprintTask } from "../../../../dist/features/project-management.js";
import { sharedAssignees } from "../../../../dist/features/work-bulk-actions.js";
import { keyboardTaskMove } from "../../../../dist/features/task-movement.js";
import { projectFields, formatValue, sortByField } from "../../../../dist/features/custom-fields.js";
import { projectStatuses, statusOf, isCustomised } from "../../../../dist/features/workflow.js";
import { openBlockers } from "../../../../dist/features/task-dependencies.js";
import { Icon, Avatar } from "./legacy.jsx";
import { dragProps, draggedTask, dropBefore } from "./dnd.js";

const GLYPHS = {
  bug: ["bug", <><path d="M9 7.5h6V14a3 3 0 0 1-6 0Z" /><path d="M10 5l1 2.5M14 5l-1 2.5M5 10.5h4M15 10.5h4M5 16.5h4M15 16.5h4M12 11v6" /></>],
  task: ["task", <rect x="7" y="7" width="10" height="10" rx="2" />],
  story: ["story", <path d="M8 5.5h8v13l-4-3-4 3Z" />],
  epic: ["epic", <path d="M13 4.5 7 13h4l-1 6.5L17 11h-4Z" />],
  custom: ["custom", <path d="M12 6.5 17.5 12 12 17.5 6.5 12Z" />],
};
const STATUS_PATHS = {
  "Not started": <circle cx="12" cy="12" r="8" />,
  "In progress": <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></>,
  "In review": <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2" /></>,
  Done: <><circle cx="12" cy="12" r="8" /><path d="m8 12 3 3 5-6" /></>,
};
const svgBase = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" };

function TypeIcon({ type = "Task" }) {
  const key = /^(bug|quality|defect)$/i.test(type) ? "bug" : /^story$/i.test(type) ? "story" : /^task$/i.test(type) ? "task" : /^epic$/i.test(type) ? "epic" : "custom";
  const [cls, path] = GLYPHS[key];
  return <span className={`type-icon type-icon-${cls}`} title={type || "Task"} aria-hidden="true"><svg {...svgBase} strokeWidth="2">{path}</svg></span>;
}
export function IssueType({ task }) {
  const status = statuses.includes(task.status) ? task.status : "Not started", label = `${task.type || "Task"} · ${status}`;
  return <span className="work-glyphs"><TypeIcon type={task.type} /><span className={`task-progress-icon task-progress-${statuses.indexOf(status)}`} title={label} role="img" aria-label={label}><svg {...svgBase} strokeWidth="1.8" aria-hidden="true">{STATUS_PATHS[status]}</svg></span></span>;
}
export function EpicChip({ workspace, task }) {
  const epic = epicOf(workspace, task);
  return epic ? <span className={`epic-chip epic-c-${epic.color}`} title={`Epic: ${epic.name}`}><i aria-hidden="true"></i>{epic.name}</span> : null;
}
export const issueKey = (task, workspace) => task.key || `BLT-${workspace.tasks.findIndex((item) => item.id === task.id) + 1}`;

/** Marks unfinished work that is waiting on something else. */
function Blocked({ task, workspace }) {
  const open = task.status === "Done" ? [] : openBlockers(workspace, task);
  if (!open.length) return null;
  const by = `Blocked by ${open.map((t) => t.key || t.title).join(", ")}`;
  return <span className="blocked-chip" title={by}>Blocked<span className="sr-only">: {by}</span></span>;
}
/** Filled-in custom fields, shown under the title. */
function FieldChips({ task, workspace }) {
  const filled = projectFields(workspace.projects.find((p) => p.id === task.project)).filter((f) => formatValue(f, task.fields?.[f.id]) !== "");
  return filled.length ? <span className="field-chips">{filled.map((f) => <span key={f.id} className="field-chip">{f.name}: {formatValue(f, task.fields[f.id])}</span>)}</span> : null;
}
function StatusSelect({ task, workspace, disabled, onStatus }) {
  const owner = workspace.projects.find((p) => p.id === task.project), current = statusOf(owner, task);
  return <select className={`jira-inline-status jira-status-${statuses.indexOf(task.status)}`} data-color={isCustomised(owner) ? current.color : undefined} value={current.id} disabled={disabled} onChange={(e) => onStatus(task.id, e.target.value)} aria-label={`Status for ${task.key || task.title}`}>{projectStatuses(owner).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>;
}
function SubtaskControls({ task, workspace, readonly, onAddSubtask }) {
  if (task.parent || task.type === "Task") return null;
  const { count, done } = taskTotals(workspace, task);
  return <>{count ? <span className="subtask-count" title={`${done} of ${count} tasks done`}>{done}/{count} tasks</span> : null}{readonly ? null : <button type="button" className="add-subtask" onClick={() => onAddSubtask(task)} aria-label={`Add task under ${task.key || task.title}`}>+ Task</button>}</>;
}

function AssigneeControl({ task, workspace, onAssign }) {
  const selected = normalizeAssignee(workspace, task.project, task.assignee), none = !selected || selected === "Unassigned";
  const face = none ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="9" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg> : initials(selected);
  return (
    <span className={`assignee-picker${none ? " is-empty" : ""}`} title={none ? "Unassigned" : selected}>
      <span className={`assignee-face avatar ${selected === "You" ? "mine" : "blue"}`} aria-hidden="true">{face}</span>
      <svg className="assignee-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <select className="task-assignee-select" data-task-assignee={task.id} value={selected} disabled={isClosedSprintTask(workspace, task)} onChange={(e) => onAssign(task.id, e.target.value)} aria-label={`Assignee for ${task.key || task.title}: ${none ? "Unassigned" : selected}`}>
        {projectAssignees(workspace, task.project).map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
    </span>
  );
}

function PointsControl({ task, workspace, readonly, onPoints }) {
  if (readonly || isClosedSprintTask(workspace, task)) return <span className="task-estimate" aria-label={`${task.points} story points`}>{task.points}</span>;
  return <input className="task-points-input" type="number" inputMode="numeric" min="0" max="999" step="1" key={`${task.id}:${task.points}`} defaultValue={Number(task.points) || 0} data-task-points={task.id} aria-label={`Story points for ${task.key || task.title}`}
    onBlur={(e) => { if (Number(e.target.value) !== Number(task.points)) onPoints(task.id, e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} />;
}

const COLUMNS = { type: "Type", key: "Key", summary: "Summary", status: "Status", assignee: "Assignee", points: "Points" };
const PAGE = 100;
/** Legacy issueTable(). Long lists render PAGE rows at a time. */
export function IssueTable({ tasks, workspace, selected, onSelect, sort, onSort, readOnlySprint = false, sprintColumn = false, onEdit, onAddSubtask, onStatus, onAssign, onPoints }) {
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => {
    const field = sort?.column?.startsWith("field:") ? projectFields(workspace.projects.find((p) => p.id === tasks[0]?.project)).find((f) => `field:${f.id}` === sort.column) : null;
    if (field) return nestTasks(sortByField(tasks, field, sort.direction));
    const owner = workspace.projects.find((p) => p.id === tasks[0]?.project);
    if (sort?.column === "status" && isCustomised(owner)) {
      const order = projectStatuses(owner), sign = sort.direction === "desc" ? -1 : 1;
      return nestTasks([...tasks].sort((a, b) => sign * (order.indexOf(statusOf(owner, a)) - order.indexOf(statusOf(owner, b)))));
    }
    return nestTasks(sortWorkTasks(tasks, workspace, sort));
  }, [tasks, workspace, sort]);
  return (
    <div className="jira-table-wrap">
      <table className="jira-issue-table" data-task-list="true">
        <thead><tr><th scope="col"><span className="sr-only">Selection</span></th>
          {Object.entries(COLUMNS).map(([column, name]) => {
            const active = sort?.column === column && ["asc", "desc"].includes(sort.direction), descending = active && sort.direction === "asc";
            return <th key={column} scope="col" aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}><button type="button" className="task-sort-button" onClick={() => onSort(column)} aria-label={`Sort by ${name}, ${descending ? "descending" : "ascending"}`}><span>{name}</span><span className="task-sort-indicator" aria-hidden="true">{active ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}</span></button></th>;
          })}
        </tr></thead>
        <tbody>
          {rows.slice(0, limit).map(({ task, child }) => {
            const readonly = readOnlySprint || isClosedSprintTask(workspace, task);
            return (
              <tr key={task.id} className={child ? "is-subtask" : ""} data-task-id={task.id} aria-describedby="task-drag-help" {...dragProps(task.id, !readonly)}>
                <td data-cell="select"><label className="jira-row-selection"><input type="checkbox" checked={selected.has(task.id)} disabled={readonly} onChange={(e) => onSelect(task.id, e.target.checked)} aria-label={`Select ${task.key || task.title}`} /></label></td>
                <td data-cell="type"><IssueType task={task} /></td>
                <td data-cell="key" className="jira-key-cell">{sprintColumn && !readonly ? <span className="task-row-grip" aria-hidden="true" title="Drag to a sprint or Backlog">⠿</span> : null}{issueKey(task, workspace)}</td>
                <td data-cell="summary" className="jira-summary-cell"><button className="jira-summary-link" onClick={() => onEdit(task)}>{task.title}</button><Blocked task={task} workspace={workspace} /><EpicChip workspace={workspace} task={task} /><FieldChips task={task} workspace={workspace} /><SubtaskControls task={task} workspace={workspace} readonly={readonly} onAddSubtask={onAddSubtask} /></td>
                <td data-cell="status" data-label="Status"><StatusSelect task={task} workspace={workspace} disabled={readonly} onStatus={onStatus} /></td>
                <td data-cell="assignee" data-label="Assignee"><span className="jira-assignee-cell"><AssigneeControl task={task} workspace={workspace} onAssign={onAssign} /></span></td>
                <td data-cell="points" className="jira-point-cell"><PointsControl task={task} workspace={workspace} readonly={readonly} onPoints={onPoints} /></td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan="8" className="jira-empty-cell">No matching work items. Try another project or search.</td></tr>}
        </tbody>
      </table>
      {rows.length > limit && <p className="gh-more-row"><button type="button" className="button secondary" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, rows.length - limit)} more ({rows.length - limit} left)</button></p>}
    </div>
  );
}

/** Legacy board(): four status lanes. Cards drag between lanes; Alt+arrows move the focused card. */
export function Board({ tasks, project, workspace, selected, onSelect, onEdit, onMove, onCreate, onLimit, readOnlySprint = false }) {
  const [over, setOver] = useState(null);
  return (
    <div className="board jira-board" aria-label="Work board">
      {projectStatuses(project).map(({ id: status, name, color }, index) => {
        const matching = tasks.filter((t) => statusOf(project, t).id === status), limit = project.wipLimits?.[status] || 0;
        return (
          <section key={status} className={`board-column jira-lane${over === status ? " drop-target" : ""}${limit && matching.length > limit ? " over-limit" : ""}`} data-drop-status={status} aria-labelledby={`lane-${index}`}
            onDragOver={(e) => { if (readOnlySprint || !draggedTask()) return; e.preventDefault(); setOver(status); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = draggedTask(); if (id && !readOnlySprint) onMove(id, status, dropBefore(e)); }}>
            <header className="board-heading"><h2 id={`lane-${index}`}>{isCustomised(project) ? <span className="status-dot" data-color={color} aria-hidden="true" /> : null}{name}</h2><span className="jira-lane-count">{matching.length}{limit ? ` / ${limit}` : ""}</span>{onLimit ? <input className="td-lane-limit" type="number" min="0" max="999" placeholder="Limit" aria-label={`Card limit for ${name}`} key={limit} defaultValue={limit || ""} onBlur={(e) => { if ((Number(e.target.value) || 0) !== limit) onLimit(status, Number(e.target.value) || 0); }} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} /> : null}</header>
            <div className="jira-lane-cards">
              {matching.map((task) => <Card key={task.id} {...{ task, workspace, selected, onSelect, onEdit, onMove, locked: readOnlySprint || isClosedSprintTask(workspace, task) }} />)}
              {!matching.length && <p className="jira-lane-empty">No work items</p>}
            </div>
            {readOnlySprint ? null : <button className="add-card" onClick={() => onCreate(status)}><Icon name="plus" /> Create work item</button>}
          </section>
        );
      })}
    </div>
  );
}
function Card({ task, workspace, selected, onSelect, onEdit, onMove, locked }) {
  const project = workspace.projects.find((p) => p.id === task.project), parent = task.parent && workspace.tasks.find((t) => t.id === task.parent);
  return (
    <div className="jira-card-wrapper" {...dragProps(task.id, !locked)} data-task-id={task.id}>
      <label className="jira-card-selection"><input type="checkbox" checked={selected.has(task.id)} disabled={locked} onChange={(e) => onSelect(task.id, e.target.checked)} aria-label={`Select ${task.key || task.title}`} /></label>
      <button className="issue-card jira-issue-card" data-card={task.id} aria-describedby="task-drag-help" onClick={() => onEdit(task)}
        onKeyDown={(e) => { if (!e.altKey || locked) return; const move = keyboardTaskMove(workspace, task.id, e.key); if (!move) return; e.preventDefault(); onMove(task.id, move.status, move.beforeId); requestAnimationFrame(() => document.querySelector(`[data-card="${CSS.escape(task.id)}"]`)?.focus()); }}>
        {task.screenshots?.[0] ? <img className="td-cover" src={task.screenshots[0].src} alt="" /> : null}
        <span className="jira-card-project">{project?.name || "Project"}</span>
        <h3>{task.title}</h3>
        <span className="tag jira-category">{task.type}</span><Blocked task={task} workspace={workspace} /><EpicChip workspace={workspace} task={task} />{parent ? <span className="parent-chip" title={`Task under ${parent.title}`}>↳ {parent.key || parent.title}</span> : null}
        <CardDetails task={task} />
        <span className="issue-bottom"><IssueType task={task} /><span className="issue-key">{issueKey(task, workspace)}</span>
          <span className="jira-points" title="Story points">{task.points} <span className="sr-only">story points</span></span>{peopleOn(task).length > 1 ? <span className="td-faces">{peopleOn(task).slice(0, 4).map((n) => <Avatar key={n} name={n} />)}</span> : <Avatar name={task.assignee} />}</span>
      </button>
    </div>
  );
}

const ACTIONS = { status: "Change status", assignee: "Assign people", sprint: "Move to sprint" };
/** Legacy bulkBar() + bulkActions(). */
export function BulkBar({ tasks, selected, workspace, onToggleAll, onClear, onApply }) {
  const [action, setAction] = useState("status"), [value, setValue] = useState("");
  const all = useRef(null);
  const chosen = tasks.filter((t) => selected.has(t.id)), count = chosen.length, partial = count > 0 && count < tasks.length;
  useEffect(() => { if (all.current) all.current.indeterminate = partial; }, [partial]);
  const oneProject = new Set(chosen.map((t) => t.project)).size === 1;
  let field = null;
  if (count) {
    const opts = action === "status" ? projectStatuses(workspace.projects.find((p) => p.id === chosen[0].project)).map((s) => [s.id, s.name]) : action === "assignee" ? sharedAssignees(workspace, chosen).map((n) => [n, n]) : [["", "Backlog"], ...(workspace.sprints || []).filter((s) => s.project === chosen[0]?.project && s.status !== "completed").map((s) => [s.id, s.title])];
    const current = opts.some(([v]) => v === value) ? value : opts[0][0];
    field = <>
      <label className="sr-only" htmlFor={action === "status" ? "bulk-status" : "bulk-value"}>{{ status: "New status", assignee: "Assign selected tasks to", sprint: "Destination sprint" }[action]}</label>
      <select id={action === "status" ? "bulk-status" : "bulk-value"} value={current} disabled={action === "sprint" && !oneProject} onChange={(e) => setValue(e.target.value)}>{opts.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      {action === "sprint" && !oneProject ? <span className="bulk-action-hint">Select tasks from one project to move sprints.</span> : null}
      <button className="button primary" disabled={action === "sprint" && !oneProject} onClick={() => onApply(action, current, chosen.map((t) => t.id))}>{{ status: "Apply status", assignee: "Assign", sprint: "Move tasks" }[action]}</button>
      <button className="button secondary" onClick={onClear}>Clear selection</button>
    </>;
  }
  return (
    <div className="work-selection-toolbar">
      <label><input ref={all} type="checkbox" checked={tasks.length > 0 && count === tasks.length} disabled={!tasks.length} aria-checked={partial ? "mixed" : count > 0} onChange={(e) => onToggleAll(e.target.checked)} /> Select all visible</label>
      <span>{count ? `${count} selected` : `${tasks.length} work items`}</span>
      {count ? <div className="work-bulk-actions"><span className="work-bulk-count">{count} selected</span>
        <div className="bulk-action-options" role="group" aria-label="Bulk action">{Object.entries(ACTIONS).map(([v, l]) => <button key={v} type="button" className="bulk-action-option" aria-pressed={action === v} onClick={() => setAction(v)}>{l}</button>)}</div>{field}</div> : null}
    </div>
  );
}

export const WorkSearch = ({ value, onChange }) => <div className="project-work-search"><label className="search-field"><Icon name="search" /><input id="work-search" type="search" aria-label="Search work items" placeholder="Search work items" maxLength={120} value={value} onChange={(e) => onChange(e.target.value)} /></label></div>;
export { totals };
