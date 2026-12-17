import { useEffect, useRef, useState } from "react";
import Modal from "../docs/Modal.jsx";
import Icon from "../docs/Icon.jsx";
import { limitsFor, formatBytes, usageBytes } from "../../pages/docs/storage-limits.js";
import { ACCEPT, inspectFiles, readFile, sheetFromCsv } from "../../pages/docs/import.js";
import { getWorkspace, update, useWorkspace } from "../../core/workspace.js";
import { allocateTaskKey } from "../../../../dist/features/task-movement.js";
import { PLANS, assertNoteCapacity } from "../../../../dist/features/plans.js";
import TaskCsvMapper from "./TaskCsvMapper.jsx";

/** Docs import flow (entry, review, report) plus NOX Sheets: CSV opens in the sheet editor or, as tasks, goes through a column mapper and preview. Plan limits are enforced before any file is read. */
export default function SheetsImportDialog({ plan, initialFiles = [], onClose, onOpen }) {
  const projects = useWorkspace((s) => s.projects).filter((p) => !p.cloudChatOnly);
  const [stage, setStage] = useState("entry"), [files, setFiles] = useState([]), [failures, setFailures] = useState([]);
  const [hold, setHold] = useState(null), [pending, setPending] = useState([]);
  const [csvMode, setCsvMode] = useState("sheet"), [dest, setDest] = useState("__personal__"), [busy, setBusy] = useState(false), [progress, setProgress] = useState(""), [report, setReport] = useState(null), [drag, setDrag] = useState(false);
  const input = useRef(null);
  const { fileBytes, totalBytes } = limitsFor(plan);
  const choose = (list) => {
    const picked = [...list]; if (!picked.length) return;
    const r = inspectFiles(picked, plan, usageBytes(getWorkspace()));
    setFiles(r.accepted); setFailures(r.failures); setStage("review");
  };
  useEffect(() => { if (initialFiles.length) choose(initialFiles); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hasCsv = files.some((f) => f.kind === "csv");

  async function run(e) {
    e.preventDefault(); if (busy || !files.length) return;
    setBusy(true);
    const project = dest === "__personal__" ? "" : dest, notes = [], tasks = [], fails = [...failures], toMap = [];
    for (let i = 0; i < files.length; i++) {
      const item = files[i]; setProgress(`Reading ${i + 1} of ${files.length}: ${item.file.name}`);
      try {
        const r = await readFile(item);
        if (r.type === "sheet") { notes.push({ title: r.title, kind: "sheet", body: "", rows: r.rows, sheet: r.sheet }); if (r.dropped) fails.push({ name: item.file.name, reason: `${r.dropped} cells beyond 5,000 rows or 100 columns were not imported.` }); }
        else if (r.type === "doc") notes.push({ title: r.title, body: r.body, ...(r.html ? { html: r.html } : {}) });
        else if (csvMode === "sheet") { const { rows, overflow } = sheetFromCsv(r.text); notes.push({ title: r.title, kind: "sheet", body: "", rows }); if (overflow) fails.push({ name: r.name, reason: `${overflow} extra rows were not imported (5,000 row limit).` }); }
        else if (!project) fails.push({ name: r.name, reason: "Tasks need a project. Choose a project to import tasks." });
        else toMap.push({ name: r.name, text: r.text });
      } catch (error) { fails.push({ name: item.file.name, reason: error.message || "Could not be imported." }); }
    }
    if (toMap.length) { setHold({ notes, fails }); setPending(toMap); setBusy(false); setProgress(""); setStage("map"); return; }
    commit(project, notes, tasks, fails);
  }
  /** Writes documents and tasks in one workspace update; storage or plan errors become report rows instead of an unhandled rejection. */
  function commit(project, notes, tasks, fails) {
    const ids = [];
    notes = notes.filter((n) => {
      try { assertNoteCapacity(null, n); return true; } catch { fails = [...fails, { name: n.title, reason: `The text is over your plan's ${(PLANS[plan]?.noteBytes || PLANS.free.noteBytes) / 1_000_000} MB per-note limit. Split it into smaller documents.` }]; return false; }
    });
    try {
      if (notes.length || tasks.length) update((d) => {
        const author = d.profile?.displayName || "You", now = Date.now();
        for (const n of notes) { const id = crypto.randomUUID(); ids.push(id); d.notes.push({ id, clientMutationId: id, project, author, createdAt: now, updatedAt: now, ...n }); }
        for (const t of tasks) d.tasks.push({ ...t, id: crypto.randomUUID(), key: allocateTaskKey(d), project, type: "Task" });
      });
    } catch (error) { fails = [...fails, { name: "Import", reason: error.message || "The workspace could not be saved." }]; ids.length = 0; notes = []; tasks = []; }
    setBusy(false); setReport({ notes: notes.length, tasks: tasks.length, fails, ids }); setStage("report");
  }

  const title = stage === "entry" ? "Import" : stage === "map" ? "Map columns to tasks" : stage === "review" ? "Import files" : report.notes + report.tasks ? "Import complete" : "Import needs attention";
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      {stage === "entry" && <section id="import-entry" className={`import-entry${drag ? " import-dragging" : ""}`}
        onDragEnter={(e) => { e.preventDefault(); setDrag(true); }} onDragOver={(e) => e.preventDefault()} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setDrag(false); choose(e.dataTransfer.files); }}>
        <div className="import-drop-zone" tabIndex={0} role="button" aria-label="Choose files or drop them here" onClick={() => input.current.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current.click(); } }}><Icon name="download" /><strong>Drop files here</strong><span>or choose files from your computer</span></div>
        <input id="import-entry-files" ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { choose(e.target.files); e.target.value = ""; }} />
        <div className="import-source-grid"><button type="button" className="button secondary" data-import-source="computer" onClick={() => input.current.click()}><Icon name="note" /><span>Computer</span></button></div>
        <p className="import-entry-help">Word (.docx), Excel (.xlsx), text, Markdown, HTML (Google Docs: download as Word or Web page) or CSV · {formatBytes(fileBytes)} per file{totalBytes ? ` · ${formatBytes(totalBytes)} total` : ""} · Up to 20 files</p>
        <p id="import-entry-status" role="status"></p>
      </section>}
      {stage === "review" && <><p>Import documents into Personal docs or a project. CSV task imports need a project.</p>
        <form id="import-form" onSubmit={run}>
          <label>Save to<select id="import-project" required value={dest} disabled={busy} onChange={(e) => setDest(e.target.value)}><option value="__personal__">Personal docs · No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <ul className="import-file-list">{files.map(({ file }) => <li key={file.name + file.size}>{file.name} ({formatBytes(file.size)})</li>)}</ul>
          {failures.length > 0 && <ul className="import-report-list" role="alert">{failures.map((f, i) => <li key={i}><strong>{f.name}</strong><span>{f.reason}</span></li>)}</ul>}
          {hasCsv && <fieldset className="import-csv-choice"><legend>What should we do with the CSV?</legend>
            <label><input type="radio" name="csv-mode" checked={csvMode === "sheet"} onChange={() => setCsvMode("sheet")} disabled={busy} /><span>Save as a sheet<small>Opens in the NOX Sheets editor. Keeps every column.</small></span></label>
            <label><input type="radio" name="csv-mode" checked={csvMode === "tasks"} onChange={() => setCsvMode("tasks")} disabled={busy} /><span>Add as tasks<small>Map columns to title, status, points, assignee and due date. Needs a project above.</small></span></label></fieldset>}
          <p className="muted">{PLANS[plan]?.name || "Free"} · Up to 20 files · {formatBytes(fileBytes)} per file{totalBytes ? ` · ${formatBytes(totalBytes)} total` : ""}</p>
          <div id="import-progress" role="status" aria-live="polite">{progress}</div>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button primary" id="confirm-import" disabled={busy || !files.length}>Import files</button></div>
        </form></>}
      {stage === "map" && <TaskCsvMapper files={pending} projects={projects} project={dest} setProject={setDest} busy={busy} onBack={() => { setStage("review"); setPending([]); }}
        onConfirm={(tasks, fails) => { setBusy(true); commit(dest === "__personal__" ? "" : dest, hold.notes, tasks, [...hold.fails, ...fails]); }} />}
      {stage === "report" && <form id="import-form" onSubmit={(e) => e.preventDefault()}>
        <p role="status">{report.notes} {report.notes === 1 ? "document" : "documents"} and {report.tasks} {report.tasks === 1 ? "task" : "tasks"} imported.</p>
        {report.fails.length > 0 && <><h3>{report.fails.length} skipped or failed</h3><ul className="import-report-list">{report.fails.map((f, i) => <li key={i}><strong>{f.name}</strong><span>{f.reason}</span></li>)}</ul></>}
        <div className="modal-actions">{report.ids.length === 1 && onOpen && <button type="button" className="button secondary" onClick={() => onOpen(report.ids[0])}>Open document</button>}<button type="button" className="button primary" onClick={onClose}>Done</button></div></form>}
    </Modal>
  );
}
