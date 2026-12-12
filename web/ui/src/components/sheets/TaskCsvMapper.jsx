import { useCallback, useEffect, useMemo, useState } from "react";
import "./sheets.css";
import { TASK_FIELDS, readTable, guessMapping, mapRecords, IMPORT_TASK_LIMIT } from "../../pages/sheets/taskImport.js";

function Mapper({ file, onChange }) {
  const table = useMemo(() => { try { return { ...readTable(file.text) }; } catch (e) { return { error: e.message || "The CSV could not be read." }; } }, [file]);
  const [mapping, setMapping] = useState(() => (table.header ? guessMapping(table.header) : {}));
  const mapped = useMemo(() => (table.records ? mapRecords(table.records, mapping, file.name) : []), [table, mapping, file.name]);
  const good = mapped.filter((m) => m.task).length;
  useEffect(() => onChange(file.name, table.error ? { tasks: [], fails: [{ name: file.name, reason: table.error }] } : { tasks: mapped.filter((m) => m.task).map((m) => m.task), fails: [...mapped.filter((m) => m.error).map((m) => ({ name: `${file.name} (row ${m.line})`, reason: m.error })), ...(table.overflow ? [{ name: file.name, reason: `${table.overflow} additional rows were not imported (limit ${IMPORT_TASK_LIMIT} per file).` }] : [])] }), [mapped]); // eslint-disable-line react-hooks/exhaustive-deps
  if (table.error) return <section className="sx-mapper"><h3>{file.name}</h3><p className="sx-bad" role="alert">{table.error}</p></section>;
  return (
    <section className="sx-mapper" aria-label={`Column mapping for ${file.name}`}>
      <h3>{file.name}</h3>
      <div className="sx-map-grid">{TASK_FIELDS.map(([field, label, required]) => (
        <label key={field}>{label}{required ? " (required)" : ""}
          <select value={mapping[field]} onChange={(e) => setMapping((m) => ({ ...m, [field]: Number(e.target.value) }))} aria-label={`${label} column`}>
            <option value={-1}>{required ? "Choose a column" : "Not mapped"}</option>
            {table.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></label>))}</div>
      <p role="status">{good} of {mapped.length} rows will be added as tasks{mapped.length - good ? `; ${mapped.length - good} will be skipped` : ""}.</p>
      <div style={{ overflowX: "auto" }}><table><thead><tr><th>Row</th>{TASK_FIELDS.map(([f, l]) => <th key={f}>{l}</th>)}<th>Result</th></tr></thead>
        <tbody>{mapped.slice(0, 6).map((m) => <tr key={m.line}><td>{m.line}</td>{TASK_FIELDS.map(([f]) => <td key={f} title={m.task?.[f] == null ? "" : String(m.task[f])}>{m.task?.[f] ?? ""}</td>)}<td className={m.error ? "sx-bad" : ""}>{m.error || "OK"}</td></tr>)}</tbody></table></div>
    </section>
  );
}

/** Column mapper and preview for "Add as tasks". Nothing is written until Confirm. */
export default function TaskCsvMapper({ files, projects, project, setProject, busy, onBack, onConfirm }) {
  const [results, setResults] = useState({});
  const record = useCallback((name, value) => setResults((r) => (r[name] === value ? r : { ...r, [name]: value })), []);
  const tasks = Object.values(results).flatMap((r) => r.tasks), fails = Object.values(results).flatMap((r) => r.fails);
  return (
    <form id="import-form" className="sx-mapper" onSubmit={(e) => { e.preventDefault(); onConfirm(tasks, fails); }}>
      <p>Match your CSV columns to task fields. Only valid rows are added; the rest are listed afterwards.</p>
      <label>Add tasks to project<select id="import-task-project" required value={project} disabled={busy} onChange={(e) => setProject(e.target.value)}>
        <option value="__personal__" disabled>Choose a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {files.map((f) => <Mapper key={f.name} file={f} onChange={record} />)}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onBack} disabled={busy}>Back</button>
        <button className="button primary" id="confirm-task-import" disabled={busy || project === "__personal__" || !tasks.length}>Add {tasks.length} task{tasks.length === 1 ? "" : "s"}</button></div>
    </form>
  );
}
