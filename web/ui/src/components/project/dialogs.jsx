// Legacy dialog bodies (app.js taskDialog, project-actions.js, project-classification.js) as JSX inside the shared #modal.
import { useState } from "react";
import { projectAssignees, normalizeAssignee } from "../../../../dist/store.js";
import { PROJECT_COLORS } from "../../../../dist/features/project-create-data.js";
import { projectWorkTypes, DEFAULT_WORK_TYPES } from "../../../../dist/features/work-classification.js";
import { isClosedSprintTask } from "../../../../dist/features/project-management.js";
import { Modal } from "./legacy.jsx";
import { projectStatuses, statusOf, findStatus, carryStatus, CATEGORIES, STATUS_COLORS, STATUS_LIMIT } from "../../../../dist/features/workflow.js";
import { FIELD_TYPES, FIELD_LIMIT, projectFields } from "../../../../dist/features/custom-fields.js";
import { blockers, blocking } from "../../../../dist/features/task-dependencies.js";
import { DetailFields, TaskExtras, RulesForm } from "./TaskDetails.jsx";
import { PriorityPicker } from "./priority.jsx";
import { REPEAT_OPTIONS } from "../../pages/calendar/calendarModel.js";
import { newEpic } from "../../pages/project/actions.js";
import { PRIORITIES } from "../../../../dist/features/task-details.js";
import { getWorkspace } from "../../core/workspace.js";

const Actions = ({ onCancel, cancel = "Cancel", submit, extra }) => <div className="modal-actions">{extra}<button type="button" className="button secondary" onClick={onCancel}>{cancel}</button>{submit && <button className="button primary">{submit}</button>}</div>;
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The input for one custom field. Checkboxes hold a boolean, everything else a string. */
function FieldInput({ field, value, onChange }) {
  if (field.type === "checkbox") return <label className="custom-check"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} /> {field.name}</label>;
  return (
    <label>{field.name}{field.type === "select"
      ? <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}><option value="">None</option>{field.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>
      : <input type={field.type === "text" ? "text" : field.type} step={field.type === "number" ? "any" : undefined} maxLength={field.type === "text" ? 200 : undefined} autoComplete="off" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />}</label>
  );
}

/** One direction of the item's links: chosen items as removable chips, plus a picker for more. */
function LinkPicker({ label, chosen, candidates, project, onChange }) {
  const items = chosen.map((id) => candidates.find((t) => t.id === id)).filter(Boolean);
  const open = candidates.filter((t) => !chosen.includes(t.id));
  const name = (t) => [t.key, t.title].filter(Boolean).join(" · ");
  return (
    <div className="task-links">
      <label>{label}<select value="" disabled={!open.length} onChange={(e) => e.target.value && onChange([...chosen, e.target.value])}>
        <option value="">{open.length ? "Add a work item…" : "No other work items"}</option>
        {open.map((t) => <option key={t.id} value={t.id}>{name(t)}</option>)}</select></label>
      {items.length ? <ul aria-label={label}>{items.map((t) => <li key={t.id}><span>{name(t)} <small>{statusOf(project, t).name}</small></span>
        <button type="button" className="text-link" aria-label={`Remove ${name(t)} from ${label}`} onClick={() => onChange(chosen.filter((id) => id !== t.id))}>Remove</button></li>)}</ul> : null}
    </div>
  );
}

export function TaskDialog({ workspace, project: initialProject, task, status = "Not started", parent = null, sprintId = "", canDelete, pickProject = false, onClose, onSave, onDelete }) {
  const [projectId, setProjectId] = useState(parent?.project || task?.project || initialProject.id);
  const project = workspace.projects.find((p) => p.id === projectId) || initialProject;
  const [form, setForm] = useState({ title: task?.title || "", description: task?.description || "", status: task ? statusOf(workspace.projects.find((p) => p.id === task.project), task).id : status, points: task?.points ?? 0, start: task?.start || "", type: task?.type || "Story", epic: task?.epic || "", due: task?.due || "", repeat: task?.repeat || "", assignee: task?.assignee || "Unassigned" });
  const [error, setError] = useState("");
  const [links, setLinks] = useState(() => ({ blockedBy: task ? blockers(workspace, task).map((t) => t.id) : [], blocks: task ? blocking(workspace, task).map((t) => t.id) : [] }));
  const [custom, setCustom] = useState(() => ({ ...task?.fields }));
  const [detail, setDetail] = useState(() => ({ priority: task?.priority || "Normal", labels: (task?.labels || []).join(", "), coassignees: task?.coassignees || [], screenshots: task?.screenshots || [] }));
  const [added, setAdded] = useState([]), [epicName, setEpicName] = useState(null);
  const live = task && workspace.tasks.find((t) => t.id === task.id);
  const useTemplate = (id) => {
    const t = (project.taskTemplates || []).find((x) => x.id === id);
    if (!t) return;
    setForm((f) => ({ ...f, title: t.title, description: t.description, type: t.type, points: t.points }));
    setDetail((d) => ({ ...d, priority: t.priority, labels: t.labels.join(", ") }));
  };
  const owner = workspace.projects.find((p) => p.id === projectId), fields = projectFields(owner);
  const candidates = workspace.tasks.filter((t) => t.project === projectId && t.id !== task?.id);
  // links never cross projects, so picking another project starts with none
  const kept = (ids) => ids.filter((id) => candidates.some((t) => t.id === id));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  if (task && isClosedSprintTask(workspace, task)) return <Modal title="Completed sprint work" onClose={onClose}><h3>{task.title}</h3><p>This work item belongs to a completed sprint and is read-only to preserve its history.</p><p>{task.key} · {statusOf(workspace.projects.find((p) => p.id === task.project), task).name} · {task.points} story points · {task.assignee || "Unassigned"}</p></Modal>;
  const isTask = !!(parent || task?.parent);
  const epics = [...(owner?.epics || []), ...added.filter((e) => !(owner?.epics || []).some((x) => x.id === e.id))];
  // Makes the epic straight away and picks it, without leaving this popup.
  const addEpic = () => {
    const name = epicName.trim(); if (!name) return;
    const result = newEpic(projectId, { name });
    if (!result.ok) return setError(result.message);
    const made = getWorkspace().projects.find((p) => p.id === projectId)?.epics?.find((e) => e.name === name);
    if (made) { setAdded((list) => [...list, made]); setForm((f) => ({ ...f, epic: made.id })); }
    setEpicName(null); setError("");
  };
  return (
    <Modal title={task ? (isTask ? "Task details" : "Work item details") : parent ? "Add task" : "Create work item"} onClose={onClose}>
      <form id="task-form" onSubmit={(e) => { e.preventDefault(); const m = onSave(projectId, { ...form, ...detail, points: Number(form.points) || 0, status: findStatus(owner, form.status).id, fields: custom, blockedBy: kept(links.blockedBy), blocks: kept(links.blocks), id: task?.id, parent: parent?.id || task?.parent || "", sprintId }); if (m) setError(m); }}>
        <label>{isTask ? "Task name" : "Work item name"}<input name="title" required autoFocus maxLength={120} value={form.title} onChange={set("title")} placeholder="What needs to happen?" /></label>
        <label>Description <span className="muted">(optional)</span><textarea name="description" maxLength={2000} rows={2} value={form.description} onChange={set("description")} /></label>
        {!task && pickProject ? <label>Project<select name="project" value={projectId} onChange={(e) => { const next = workspace.projects.find((p) => p.id === e.target.value); setForm((f) => ({ ...f, epic: "", status: carryStatus(owner, next, f.status) })); setAdded([]); setProjectId(e.target.value); }}>{workspace.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label> : null}
        {task ? <label>Status<select name="status" value={findStatus(owner, form.status).id} onChange={set("status")}>{projectStatuses(owner).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label> : null}
        {parent ? <p className="task-parent-note">Task under <strong>{parent.key || ""} {parent.title}</strong></p> : task?.parent ? null : <div className="form-two" id="task-classification">
          <label>Type<select name="type" value={form.type} onChange={set("type")}>{projectWorkTypes(project, task?.type || "").map((n) => <option key={n}>{n}</option>)}</select></label>
          <label>Epic<select name="epic" value={form.epic} onChange={(e) => (e.target.value === "+" ? setEpicName("") : set("epic")(e))}><option value="">No epic</option>{epics.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}<option value="+">+ New epic…</option></select></label></div>}
        {epicName !== null ? <div className="epic-new">
          <input aria-label="New epic name" autoFocus maxLength={60} placeholder="Epic name" value={epicName} onChange={(e) => setEpicName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addEpic(); } }} />
          <button type="button" className="button primary" disabled={!epicName.trim()} onClick={addEpic}>Add epic</button>
          <button type="button" className="button secondary" onClick={() => setEpicName(null)}>Cancel</button></div> : null}
        <div className="form-two"><label>Assignee<select name="assignee" value={normalizeAssignee(workspace, projectId, form.assignee)} onChange={set("assignee")}>{projectAssignees(workspace, projectId).map((n) => <option key={n}>{n}</option>)}</select></label>
          <label>Story points<input type="number" name="points" min="0" max="999" step="1" value={form.points} onChange={set("points")} /></label></div>
        <PriorityPicker value={detail.priority} options={PRIORITIES} onChange={(priority) => setDetail((d) => ({ ...d, priority }))} />
        <div className="form-two"><label>Start date <span className="muted">(optional)</span><input name="start" type="date" value={form.start} max={form.due || undefined} onChange={set("start")} /></label>
          <label>Due date <span className="muted">(optional)</span><input name="due" type="date" value={form.due} min={form.start || undefined} onChange={set("due")} /></label></div>
        <label>Repeat<select name="repeat" value={form.repeat} onChange={set("repeat")}>{REPEAT_OPTIONS.map(([val, lbl]) => <option key={val || "none"} value={val}>{lbl}</option>)}</select></label>
        <details className="task-more" open={!!task}><summary>More options</summary><div>
          {!task && project.taskTemplates?.length ? <label>Start from a template<select defaultValue="" onChange={(e) => useTemplate(e.target.value)}><option value="">Blank</option>{project.taskTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label> : null}
          <DetailFields workspace={workspace} projectId={projectId} value={{ ...detail, assignee: form.assignee }} onChange={({ assignee, ...next }) => setDetail(next)} />
          {fields.map((field) => <FieldInput key={field.id} field={field} value={custom[field.id]} onChange={(value) => setCustom((c) => ({ ...c, [field.id]: value }))} />)}
          <LinkPicker project={owner} label="Blocked by" chosen={kept(links.blockedBy)} candidates={candidates.filter((t) => !links.blocks.includes(t.id))} onChange={(blockedBy) => setLinks((l) => ({ ...l, blockedBy }))} />
          <LinkPicker project={owner} label="Blocks" chosen={kept(links.blocks)} candidates={candidates.filter((t) => !links.blockedBy.includes(t.id))} onChange={(blocks) => setLinks((l) => ({ ...l, blocks }))} />
        </div></details>
        <p role="alert" id="project-action-error">{error}</p>
        <Actions onCancel={onClose} submit={task ? "Save changes" : parent ? "Add task" : "Create work item"} extra={task && canDelete ? <button type="button" className="text-link danger" onClick={() => onDelete(task)}>Delete work item</button> : null} />
      </form>
      {live ? <TaskExtras workspace={workspace} project={project} task={live} draft={{ ...form, ...detail }} /> : null}
    </Modal>
  );
}

export function SprintDialog({ count, onClose, onCreate }) {
  const today = new Date(), end = new Date(today); end.setDate(end.getDate() + 14);
  const [f, setF] = useState({ title: `Sprint ${count + 1}`, start: localDate(today), end: localDate(end) }), [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Create sprint" onClose={onClose}>
      <form id="sprint-form" onSubmit={(e) => { e.preventDefault(); const m = onCreate(f); if (m) setError(m); }}>
        <label>Sprint name<input name="title" required maxLength={80} placeholder={`Sprint ${count + 1}`} value={f.title} onChange={set("title")} /></label>
        <div className="form-two"><label>Start date<input name="start" type="date" required value={f.start} onChange={set("start")} /></label><label>End date<input name="end" type="date" required value={f.end} onChange={set("end")} /></label></div>
        <p className="muted">Create a plan, assign work in Backlog, then start the sprint. One sprint can be active per project.</p>
        <p id="project-action-error" role="status">{error}</p><Actions onCancel={onClose} submit="Create sprint" />
      </form>
    </Modal>
  );
}

export function CompleteSprintDialog({ remaining, onClose, onConfirm }) {
  const [error, setError] = useState("");
  return (
    <Modal title="Complete sprint" onClose={onClose}>
      <form id="complete-sprint-form" onSubmit={(e) => { e.preventDefault(); const m = onConfirm(); if (m) setError(m); }}>
        <p>{remaining} unfinished work {remaining === 1 ? "item will" : "items will"} return to Backlog. Completed work stays with the sprint.</p>
        <p id="project-action-error" role="status">{error}</p><Actions onCancel={onClose} submit="Complete sprint" />
      </form>
    </Modal>
  );
}

export function LinkDialog({ onClose, onAdd }) {
  const [f, setF] = useState({ title: "", url: "" }), [error, setError] = useState("");
  return (
    <Modal title="Add development link" onClose={onClose}>
      <form id="development-link-form" onSubmit={(e) => { e.preventDefault(); const m = onAdd(f.title, f.url); if (m) setError(m); }}>
        <label>Name<input name="title" maxLength={100} required placeholder="Repository, designs, deployment…" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label>URL<input name="url" type="url" maxLength={2048} required placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
        <p id="project-action-error" role="status">{error}</p><Actions onCancel={onClose} submit="Add link" />
      </form>
    </Modal>
  );
}

export function EpicDialog({ project, epic, onClose, onSave, onDelete }) {
  const [f, setF] = useState({ name: epic?.name || "", color: epic?.color || PROJECT_COLORS[(project.epics || []).length % PROJECT_COLORS.length] }), [error, setError] = useState("");
  return (
    <Modal title={epic ? "Edit epic" : "New epic"} onClose={onClose}>
      <form id="epic-form" className="classification-form" onSubmit={(e) => { e.preventDefault(); const m = onSave(f); if (m) setError(m); }}>
        <label>Epic name<input name="name" required maxLength={60} autoComplete="off" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Public launch" /></label>
        <fieldset className="epic-colors"><legend>Color</legend>{PROJECT_COLORS.map((c) => <label key={c} className={`epic-swatch epic-c-${c}`}><input type="radio" name="color" value={c} checked={f.color === c} onChange={() => setF({ ...f, color: c })} /><span className="sr-only">{c}</span><i aria-hidden="true"></i></label>)}</fieldset>
        <p id="classification-error" role="alert">{error}</p>
        <Actions onCancel={onClose} submit={epic ? "Save epic" : "Create epic"} extra={epic ? <button type="button" className="text-link danger" onClick={() => { if (confirm("Delete this epic? Its work items stay, just without an epic.")) onDelete(); }}>Delete epic</button> : null} />
      </form>
    </Modal>
  );
}

/** One status: rename on leaving the box, recolour, reorder, or remove after choosing where its items go. */
function StatusRow({ status, others, index, last, count, onEdit, onShift, onRemove }) {
  const [name, setName] = useState(status.name), [removing, setRemoving] = useState(false), [target, setTarget] = useState(others[0]?.id || "");
  const rename = () => { if (name.trim() !== status.name && !onEdit({ name })) setName(status.name); };
  const destination = others.some((s) => s.id === target) ? target : others[0]?.id || "";
  return (
    <li className="status-row">
      <span className="status-dot" data-color={status.color} aria-hidden="true" />
      <input aria-label={`Name of status ${status.name}`} maxLength={30} value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); rename(); } }} />
      <select aria-label={`Colour of ${status.name}`} value={status.color} onChange={(e) => onEdit({ color: e.target.value })}>{STATUS_COLORS.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select>
      <span className="status-row-meta"><small className="muted">{CATEGORIES[status.category]} · {count} {count === 1 ? "item" : "items"}</small>
        <button type="button" className="text-link" disabled={index === 0} aria-label={`Move ${status.name} earlier`} onClick={() => onShift(-1)}>↑</button>
        <button type="button" className="text-link" disabled={last} aria-label={`Move ${status.name} later`} onClick={() => onShift(1)}>↓</button>
        <button type="button" className="text-link" aria-label={`Remove status ${status.name}`} aria-expanded={removing} onClick={() => setRemoving(!removing)}>Remove</button></span>
      {removing ? <span className="status-row-remove"><label>Move its work items to<select value={destination} onChange={(e) => setTarget(e.target.value)}>{others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <button type="button" className="button secondary" onClick={() => onRemove(destination)}>Remove status</button></span> : null}
    </li>
  );
}

export function StatusesDialog({ project, tasks, onClose, onAdd, onEdit, onShift, onRemove }) {
  const [form, setForm] = useState({ name: "", category: "progress", color: "blue" }), [error, setError] = useState("");
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const list = projectStatuses(project), report = (message) => { setError(message); return !message; };
  return (
    <Modal title="Workflow statuses" onClose={onClose}>
      <form id="status-form" className="classification-form" onSubmit={(e) => { e.preventDefault(); if (report(onAdd(form))) setForm({ ...form, name: "" }); }}>
        <p className="muted">These are the board columns for this project, left to right. A status's category decides how reports count its work. Up to {STATUS_LIMIT}.</p>
        <ul className="status-manage">{list.map((s, i) => <StatusRow key={`${s.id}:${s.name}`} status={s} index={i} last={i === list.length - 1} others={list.filter((o) => o.id !== s.id)}
          count={tasks.filter((t) => statusOf(project, t).id === s.id).length} onEdit={(changes) => report(onEdit(s.id, changes))} onShift={(step) => report(onShift(s.id, step))} onRemove={(to) => report(onRemove(s.id, to))} />)}</ul>
        <label>New status<input name="name" maxLength={30} autoComplete="off" placeholder="e.g. QA" value={form.name} onChange={set("name")} /></label>
        <div className="form-two"><label>Category<select name="category" value={form.category} onChange={set("category")}>{Object.entries(CATEGORIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Colour<select name="color" value={form.color} onChange={set("color")}>{STATUS_COLORS.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select></label></div>
        <p id="classification-error" role="alert">{error}</p><Actions onCancel={onClose} cancel="Done" submit="Add status" />
      </form>
    </Modal>
  );
}

export function FieldsDialog({ project, onClose, onAdd, onRemove }) {
  const [form, setForm] = useState({ name: "", type: "text", options: "" }), [error, setError] = useState("");
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const fields = projectFields(project);
  return (
    <Modal title="Custom fields" onClose={onClose}>
      <form id="field-form" className="classification-form" onSubmit={(e) => { e.preventDefault(); const m = onAdd(form); setError(m); if (!m) setForm({ name: "", type: form.type, options: "" }); }}>
        <p className="muted">Extra fields on every work item in this project. Up to {FIELD_LIMIT}. Removing a field deletes what was entered in it.</p>
        {fields.length ? <ul className="type-manage">{fields.map((f) => <li key={f.id}><span>{f.name} <small className="muted">{FIELD_TYPES[f.type]}{f.options ? `: ${f.options.join(", ")}` : ""}</small></span>
          <button type="button" className="text-link" aria-label={`Remove field ${f.name}`} onClick={() => { if (confirm(`Remove ${f.name} and everything entered in it?`)) setError(onRemove(f.id)); }}>Remove</button></li>)}</ul> : null}
        <label>New field<input name="name" maxLength={40} autoComplete="off" placeholder="e.g. Customer" value={form.name} onChange={set("name")} /></label>
        <label>Type<select name="type" value={form.type} onChange={set("type")}>{Object.entries(FIELD_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        {form.type === "select" ? <label>Options, separated by commas<input name="options" autoComplete="off" value={form.options} onChange={set("options")} /></label> : null}
        <p id="classification-error" role="alert">{error}</p><Actions onCancel={onClose} cancel="Done" submit="Add field" />
      </form>
    </Modal>
  );
}

export function TypesDialog({ project, onClose, onAdd, onRemove }) {
  const [name, setName] = useState(""), [error, setError] = useState("");
  return (
    <Modal title="Work item types" onClose={onClose}>
      <form id="type-form" className="classification-form" onSubmit={(e) => { e.preventDefault(); const m = onAdd(name); if (m) setError(m); else setName(""); }}>
        <p className="muted">Story, Task and Bug are built in. Add your own, such as Spike or Design. Removing a type moves its work items to Task.</p>
        <ul className="type-manage">{projectWorkTypes(project).map((n) => <li key={n}><span>{n}</span>{DEFAULT_WORK_TYPES.includes(n) ? <small className="muted">Built in</small> : <button type="button" className="text-link danger" aria-label={`Remove type ${n}`} onClick={() => { const m = onRemove(n); if (m) setError(m); }}>Remove</button>}</li>)}</ul>
        <label>New type<input name="name" maxLength={24} autoComplete="off" placeholder="e.g. Spike" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p id="classification-error" role="alert">{error}</p><Actions onCancel={onClose} cancel="Done" submit="Add type" />
      </form>
    </Modal>
  );
}

export function RulesDialog({ workspace, project, onClose, onSave }) {
  const [error, setError] = useState("");
  return <Modal title="Automation rules" onClose={onClose}><RulesForm workspace={workspace} project={project} statuses={projectStatuses(project)} onSave={(rules) => setError(onSave(rules))} /><p role="alert">{error}</p></Modal>;
}
