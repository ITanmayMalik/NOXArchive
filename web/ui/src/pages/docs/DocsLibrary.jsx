import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import "./docs-library.css";
import { useWorkspace, update } from "../../core/workspace.js";
import { accountPlan } from "../../../../dist/features/cloud/account-session.js";
import { usageBytes, limitsFor, meterLabel } from "./storage-limits.js";
import { listDocuments, libraryTitle, listFolders, addFolder, moveFolder, cleanFolderName, isSharedWithYou, sortDocuments, timeAgo, SORTS } from "./library.js";
import Icon from "../../components/docs/Icon.jsx";
import Modal from "../../components/docs/Modal.jsx";
import Select from "../../components/Select.jsx";
import HoldButton from "../../components/HoldButton.jsx";
import ImportDialog from "../../components/sheets/SheetsImportDialog.jsx";
import { SharedSheets } from "../../components/sheets/Live.jsx";
import SheetIcon from "../../components/sheets/SheetIcon.jsx";
import FileIcon from "../../components/docs/FileIcon.jsx";
import ProjectMark from "../../components/home/ProjectMark.jsx";
import { newSheetNote } from "../sheets/create.js";
import { createEvaluator, displayText, isFormula } from "../sheets/formula.js";
import { Breadcrumbs, NoteDialog } from "../../components/docs/NoteDialog.jsx";

const VIEWS = [["all", "All files"], ["recent", "Recent"], ["shared", "Shared with you"]];
const PAGE_SIZE = 10;
const stored = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private browsing */ } };

/** Compact read-only spreadsheet table thumbnail shown inside Drive grid cards. */
function SheetPreview({ note }) {
  const rows = Array.isArray(note.rows) ? note.rows : note.sheet?.tabs?.[0]?.rows || [];
  const fmt = note.sheet?.fmt || {};
  const tabs = Array.isArray(note.sheet?.tabs) ? note.sheet.tabs : null;
  const book = tabs ? { sheets: tabs.map((t, i) => ({ name: t.name || `Sheet ${i + 1}`, rows: i === 0 ? rows : (t.rows || []), names: t.names })), self: 0 } : undefined;
  const hasContent = rows.some((r) => Array.isArray(r) && r.some((cell) => String(cell ?? "").trim() !== ""));
  let evaluator = null;
  if (hasContent) {
    try { evaluator = createEvaluator(rows, book); } catch { evaluator = null; }
  }
  const rowCount = hasContent ? Math.min(Math.max(rows.length, 4), 5) : 5;
  const colCount = hasContent
    ? Math.max(3, Math.min(4, rows.slice(0, rowCount).reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0)))
    : 4;
  return (
    <div className={`drive-sheet-preview${hasContent ? "" : " is-empty"}`}>
      <table>
        <tbody>
          {Array.from({ length: rowCount }, (_, r) => (
            <tr key={r} className={r === 0 && hasContent ? "is-head" : undefined}>
              {Array.from({ length: colCount }, (_, c) => {
                const f = fmt[`${r},${c}`];
                const raw = rows[r]?.[c] ?? "";
                let text = "";
                if (hasContent && raw !== "") {
                  if (evaluator && (isFormula(raw) || f?.n)) {
                    try { text = String(displayText(evaluator.value(r, c), f?.n) ?? raw); } catch { text = String(raw); }
                  } else text = String(raw);
                }
                const cls = [f?.b ? "is-bold" : "", f?.a === "r" ? "is-right" : ""].filter(Boolean).join(" ") || undefined;
                return <td key={c} className={cls}>{text}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Docs laid out like a drive: folders first, then files. Given a project, it shows only that project's. */
export default function DocsLibrary({ open, project: only = null }) {
  const state = useWorkspace(), plan = accountPlan();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(""), [dialog, setDialog] = useState(null), [folderDialog, setFolderDialog] = useState(null), [drop, setDrop] = useState([]);
  const [view, setView] = useState("all"), [picked, setScope] = useState("all"), scope = only ? only.id : picked;
  const [sort, setSort] = useState(() => stored("nox-docs-sort", "opened")), [layout, setLayout] = useState(() => stored("nox-docs-layout", "grid"));
  const [limit, setLimit] = useState(PAGE_SIZE);
  const here = params.get("folder") || "", home = only ? only.id : params.get("in") || "";
  useEffect(() => { setLimit(PAGE_SIZE); }, [only?.id, view, scope, sort, here, home, query]);
  // Watches the address, so the header button also works when this page is already open.
  useEffect(() => { if (params.get("import")) { setDialog({ type: "import" }); const n = new URLSearchParams(params); n.delete("import"); setParams(n, { replace: true }); } }, [params, setParams]);
  const all = useMemo(() => listDocuments(state, query), [state, query]);
  const folders = useMemo(() => listFolders(state), [state]);
  const usage = useMemo(() => usageBytes(state), [state]);
  const { totalBytes } = limitsFor(plan);
  const projectName = (id) => (id ? state.projects.find((p) => p.id === id)?.name || "Project" : "Personal");
  const inside = view === "all" && !query;
  const scoped = (project) => scope === "all" || (scope === "personal" ? !project : project === scope);

  const docs = sortDocuments(all.filter((n) => {
    if (here && inside) return (n.project || "") === home && (n.folder || "") === here;
    if (!scoped(n.project || "")) return false;
    if (view === "recent") return n.visited > 0;
    if (view === "shared") return isSharedWithYou(state, n);
    return query ? true : !n.folder;
  }), view === "recent" ? "opened" : sort);
  const shown = inside ? folders.filter((f) => {
    const parent = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    return here ? f.project === home && parent === here : !parent && scoped(f.project);
  }) : [];
  const visible = docs.slice(0, limit);
  const remaining = Math.max(0, docs.length - visible.length);
  const groups = sort === "project" && view !== "recent" ? [...new Set(visible.map((n) => n.projectName))].map((name) => [name, visible.filter((n) => n.projectName === name)]) : [["Files", visible]];

  const goFolder = (project, path) => setParams(path ? { folder: path, ...(project && !only ? { in: project } : {}) } : {});
  const place = () => (here ? { project: home, folder: here } : { project: scope === "all" || scope === "personal" ? "" : scope });
  const create = () => {
    const id = crypto.randomUUID();
    update((d) => { d.notes.push({ id, clientMutationId: id, project: "", ...place(), author: d.profile?.displayName || "You", title: "", body: "", createdAt: Date.now(), updatedAt: Date.now() }); });
    open(id);
  };
  const createSheet = () => { const id = crypto.randomUUID(); update((d) => { d.notes.push({ ...newSheetNote(d, id), ...place() }); }); open(id, "sheet"); };
  const importing = (files = []) => { setDrop(files); setDialog({ type: "import" }); };
  const dropOnFolder = (e, folder) => {
    const id = e.dataTransfer.getData("text/nox-doc");
    if (!id) return;
    e.preventDefault(); e.stopPropagation();
    update((d) => { const n = d.notes.find((x) => x.id === id); if (n && (n.project || "") === folder.project) n.folder = folder.path; });
  };

  const meta = (n) => {
    if (sort === "edited" || !n.visited) { const at = n.updatedAt || n.createdAt; return n.editedBy ? `Edited ${timeAgo(at)} by ${n.editedBy}` : at ? `Edited ${timeAgo(at)}` : n.author || "You"; }
    return `Opened ${timeAgo(n.visited)}`;
  };
  const icon = (n) => (n.kind === "sheet" ? <SheetIcon className="sx-library-icon" /> : <FileIcon />);
  const more = (n) => <button className="icon-button note-manage-button" type="button" aria-label={`Actions for ${libraryTitle(n).slice(0, 90)}`} title="Document actions" onClick={() => setDialog({ type: "options", id: n.id })}><Icon name="more" /></button>;
  const file = (n) => (
    <article key={n.id} className="drive-file" onContextMenu={(e) => { e.preventDefault(); setDialog({ type: "options", id: n.id }); }} draggable onDragStart={(e) => e.dataTransfer.setData("text/nox-doc", n.id)}>
      <button type="button" className="drive-open" data-action="open-note" onClick={() => open(n.id, n.kind)}>
        <span className={`drive-preview${n.kind === "sheet" ? " is-sheet" : ""}`} aria-hidden="true">{n.kind === "sheet" ? <SheetPreview note={n} /> : <span>{String(n.body || "").slice(0, 320) || "Empty document"}</span>}</span>
        <span className="drive-name">{icon(n)}<strong>{libraryTitle(n)}</strong></span>
        <span className="drive-meta">{meta(n)}</span>
      </button>
      <span className="drive-where">{n.project ? <a href={`/project/${encodeURIComponent(n.project)}/docs`}>{n.projectName}</a> : <span>Personal</span>}</span>
      {more(n)}
    </article>
  );

  const trail = here ? here.split("/") : [];
  const nothing = !docs.length && !shown.length;
  return (
    <div className={`docs-library drive${only ? " in-project" : ""}`} onDragOver={(e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); }} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); importing([...e.dataTransfer.files]); } }}>
      {!only && <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Docs" }]} />}
      <header className="page-heading"><div className="heading-row"><div>{only ? <h2>Documents</h2> : <h1>Docs</h1>}</div>
        <div className="document-library-actions">
          <span className="docs-meter" data-unlimited={!totalBytes} data-high={totalBytes ? usage / totalBytes > 0.9 : false}><strong id="docs-meter-label">{meterLabel(plan, usage)}</strong>
            {totalBytes ? <span className="docs-meter-bar" role="meter" aria-labelledby="docs-meter-label" aria-valuemin={0} aria-valuemax={totalBytes} aria-valuenow={usage}><i style={{ transform: `scaleX(${Math.max(usage / totalBytes, 0.01)})` }} /></span> : null}</span>
          <button className="button secondary" onClick={() => setFolderDialog({ type: "new" })}><Icon name="projects" /> New folder</button>
          {!only && <button className="button secondary" onClick={() => importing()}><Icon name="download" /> Import</button>}
          <button className="button secondary sx-new-sheet" aria-label="New sheet" title="New sheet" onClick={createSheet}><SheetIcon /><span>New sheet</span></button>
          <button className="button primary" onClick={create}><FileIcon /> New document</button></div></div></header>
      <label className="search-field"><Icon name="search" /><input id="docs-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={120} placeholder="Search in Docs" aria-label="Search documents" /></label>
      <div className="drive-bar">
        <div className="drive-tabs" role="tablist" aria-label="Which files">{VIEWS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? "active" : ""} onClick={() => { setView(id); if (here) setParams({}); }}>{label}</button>)}</div>
        <div className="drive-filters">
          {!here && !only && <Select label="Project" value={scope} onChange={setScope} options={[{ value: "all", label: "All projects" }, { value: "personal", label: "Personal" }, ...state.projects.map((p) => ({ value: p.id, label: p.name }))]} />}
          {view !== "recent" && <Select label="Sort by" value={sort} onChange={(v) => { setSort(v); keep("nox-docs-sort", v); }} options={SORTS.map(([value, label]) => ({ value, label }))} />}
          <div className="drive-layout" role="tablist" aria-label="Layout">{[["grid", "Cards"], ["list", "List"]].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={layout === id} className={layout === id ? "active" : ""} onClick={() => { setLayout(id); keep("nox-docs-layout", id); }}>{label}</button>)}</div>
        </div>
      </div>
      {here && inside && <nav className="drive-trail" aria-label="Folder">
        <button type="button" onClick={() => setParams({})}>All files</button>{home && !only && <><span aria-hidden="true">/</span><span className="drive-place">{projectName(home)}</span></>}
        {trail.map((name, i) => <span key={i} className="drive-step"><span aria-hidden="true">/</span><button type="button" aria-current={i === trail.length - 1 ? "page" : undefined} onClick={() => goFolder(home, trail.slice(0, i + 1).join("/"))}>{name}</button></span>)}
      </nav>}
      {!only && <SharedSheets onOpen={(id) => open(id, "sheet")} />}
      {shown.length > 0 && <section aria-label="Folders"><h2 className="drive-heading">Folders</h2><div className="drive-folders">
        {shown.map((f) => <div key={f.key} className="drive-folder-card" onContextMenu={(e) => { e.preventDefault(); setFolderDialog({ type: "options", folder: f }); }}>
          <button type="button" className="drive-folder" onClick={() => goFolder(f.project, f.path)} onDragOver={(e) => { if (e.dataTransfer.types.includes("text/nox-doc")) e.preventDefault(); }} onDrop={(e) => dropOnFolder(e, f)}>
            <span className="drive-folder-glyph" aria-hidden="true"><Icon name="projects" />{f.project && !only ? <i className="drive-folder-project"><ProjectMark project={state.projects.find((p) => p.id === f.project)} /></i> : null}</span><span><strong>{f.name}</strong><small>{f.project ? `${projectName(f.project)} · ` : ""}{f.count} {f.count === 1 ? "file" : "files"}</small></span></button>
          <button type="button" className="icon-button drive-folder-more" aria-label={`Folder options for ${f.name}`} title="Folder options" onClick={() => setFolderDialog({ type: "options", folder: f })}><Icon name="more" /></button>
        </div>)}
      </div></section>}
      {docs.length > 0 && groups.map(([name, list]) => <section key={name} aria-label={name}><h2 className="drive-heading">{name}</h2><div className={`drive-files is-${layout}`}>{list.map(file)}</div></section>)}
      {remaining > 0 && <div className="drive-more"><button type="button" className="button secondary" onClick={() => setLimit((n) => n + PAGE_SIZE)}>Load more</button><span className="drive-more-count">Showing {visible.length} of {docs.length}</span></div>}
      {nothing && <div className="empty-state"><h2>{query ? "Nothing found" : view === "shared" ? "Nothing shared with you yet" : view === "recent" ? "Nothing opened yet" : here ? "This folder is empty" : "No documents yet"}</h2>
        <p>{here ? "Create a document here, or drag one onto the folder." : view === "all" && !query ? "Create a document or a folder to get started." : "Files appear here as you use them."}</p></div>}
      {dialog?.type === "import" && <ImportDialog plan={plan} initialFiles={drop} onClose={() => setDialog(null)} onOpen={(id) => { setDialog(null); open(id, state.notes.find((n) => n.id === id)?.kind); }} />}
      {dialog && dialog.type !== "import" && <NoteDialog dialog={dialog} setDialog={setDialog} />}
      {folderDialog && <FolderDialog type={folderDialog.type} folder={folderDialog.folder} onPick={(type) => setFolderDialog({ ...folderDialog, type })} here={here} home={home} scope={scope} projects={state.projects.filter((p) => !p.cloudChatOnly)} onClose={() => setFolderDialog(null)} goFolder={goFolder} />}
    </div>
  );
}

/** Make, rename or remove a folder. Renaming and removing are reached from the folder's own menu. Removing keeps the files: they move up a level. */
function FolderDialog({ type, folder, onPick, here, home, scope, projects, onClose }) {
  const target = folder?.path || "", owner = folder?.project || "", name = folder?.name || "";
  const parent = target.includes("/") ? target.slice(0, target.lastIndexOf("/")) : "";
  const submit = (e) => {
    e.preventDefault();
    const fields = e.currentTarget.elements, next = cleanFolderName(fields.name.value);
    if (!next) return;
    if (type === "new") {
      const project = here ? home : fields.project.value, path = here ? `${here}/${next}` : next;
      update((d) => addFolder(d, project, path));
    } else {
      const path = parent ? `${parent}/${next}` : next;
      update((d) => moveFolder(d, owner, target, path));
    }
    onClose();
  };
  if (type === "options") return (
    <Modal title="Folder options" onClose={onClose}><section className="note-management"><p className="note-management-title">{name}</p><div className="note-management-options">
      <button type="button" onClick={() => onPick("rename")}><Icon name="note" /> Rename</button>
      <button type="button" className="danger" onClick={() => onPick("remove")}><Icon name="close" /> Remove folder</button></div></section></Modal>
  );
  if (type === "remove") return (
    <Modal title="Remove folder" onClose={onClose}><section className="note-management"><p>Remove <strong>{name}</strong>?</p><p className="muted">Nothing inside is deleted. It moves up one level.</p>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Keep folder</button><HoldButton onConfirm={() => { update((d) => moveFolder(d, owner, target, parent)); onClose(); }}>Hold to remove</HoldButton></div></section></Modal>
  );
  return (
    <Modal title={type === "new" ? "New folder" : "Rename folder"} onClose={onClose}><form className="note-management" onSubmit={submit}>
      <label>Name<input name="name" required autoFocus maxLength={60} defaultValue={type === "rename" ? name : ""} /></label>
      {type === "new" && !here && <label>Where<select name="project" defaultValue={scope === "all" || scope === "personal" ? "" : scope}><option value="">Personal</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary">{type === "new" ? "Create" : "Rename"}</button></div>
    </form></Modal>
  );
}
