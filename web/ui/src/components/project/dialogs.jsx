// Legacy dialog bodies (app.js taskDialog, project-actions.js, project-classification.js) as JSX inside the shared #modal.
import { useState } from "react";
import { statuses, projectAssignees, normalizeAssignee } from "../../../../dist/store.js";
import { PROJECT_COLORS } from "../../../../dist/features/project-create-data.js";
import { projectWorkTypes, DEFAULT_WORK_TYPES } from "../../../../dist/features/work-classification.js";
import { isClosedSprintTask } from "../../../../dist/features/project-management.js";
import { Modal } from "./legacy.jsx";

const Actions = ({ onCancel, cancel = "Cancel", submit, extra }) => <div className="modal-actions">{extra}<button type="button" className="button secondary" onClick={onCancel}>{cancel}</button>{submit && <button className="button primary">{submit}</button>}</div>;
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function TaskDialog({ workspace, project: initialProject, task, status = "Not started", parent = null, sprintId = "", canDelete, onClose, onSave, onDelete }) {
  const [projectId, setProjectId] = useState(parent?.project || task?.project || initialProject.id);
  const project = workspace.projects.find((p) => p.id === projectId) || initialProject;
  const [form, setForm] = useState({ title: task?.title || "", description: task?.description || "", status: task?.status || status, points: task?.points ?? 3, type: task?.type || "Story", epic: task?.epic || "", due: task?.due || "", assignee: task?.assignee || "Unassigned" });
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  if (task && isClosedSprintTask(workspace, task)) return <Modal title="Completed sprint work" onClose={onClose}><h3>{task.title}</h3><p>This work item belongs to a completed sprint and is read-only to preserve its history.</p><p>{task.key} · {task.status} · {task.points} story points · {task.assignee || "Unassigned"}</p></Modal>;
  const isTask = !!(parent || task?.parent);
  return (
    <Modal title={task ? (isTask ? "Task details" : "Work item details") : parent ? "Add task" : "Create work item"} onClose={onClose}>
      <form id="task-form" onSubmit={(e) => { e.preventDefault(); const m = onSave(projectId, { ...form, id: task?.id, parent: parent?.id || task?.parent || "", sprintId }); if (m) setError(m); }}>
        <label>{isTask ? "Task name" : "Work item name"}<input name="title" required maxLength={120} value={form.title} onChange={set("title")} placeholder="What needs to happen?" /></label>
        <label>Description <span className="muted">(optional)</span><textarea name="description" maxLength={2000} rows={3} value={form.description} onChange={set("description")} /></label>
        <label>Project<select name="project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>{workspace.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="form-two"><label>Status<select name="status" value={form.status} onChange={set("status")}>{statuses.map((s) => <option key={s}>{s}</option>)}</select></label><label>Story points<input type="number" name="points" min="0" max="999" step="1" required value={form.points} onChange={set("points")} /></label></div>
        {parent ? <p className="task-parent-note">Task under <strong>{parent.key || ""} {parent.title}</strong></p> : task?.parent ? null : <div className="form-two" id="task-classification">
          <label>Type<select name="type" value={form.type} onChange={set("type")}>{projectWorkTypes(project, task?.type || "").map((n) => <option key={n}>{n}</option>)}</select></label>
          <label>Epic<select name="epic" value={form.epic} onChange={set("epic")}><option value="">No epic</option>{(project.epics || []).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label></div>}
        <label>Due date <span className="muted">(optional)</span><input name="due" type="date" value={form.due} onChange={set("due")} /></label>
        <label>Assignee<select name="assignee" value={normalizeAssignee(workspace, projectId, form.assignee)} onChange={set("assignee")}>{projectAssignees(workspace, projectId).map((n) => <option key={n}>{n}</option>)}</select></label>
        <p role="alert" id="project-action-error">{error}</p>
        <Actions onCancel={onClose} submit={task ? "Save changes" : parent ? "Add task" : "Create work item"} extra={task && canDelete ? <button type="button" className="text-link danger" onClick={() => onDelete(task)}>Delete work item</button> : null} />
      </form>
    </Modal>
  );
}

export function SprintDialog({ count, onClose, onCreate }) {
  const today = new Date(), end = new Date(today); end.setDate(end.getDate() + 14);
  const [f, setF] = useState({ title: "", start: localDate(today), end: localDate(end) }), [error, setError] = useState("");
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
