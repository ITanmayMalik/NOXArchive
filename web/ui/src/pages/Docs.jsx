import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import "./docs/docs-extra.css";
import { useWorkspace, update } from "../core/workspace.js";
import { accountPlan } from "../../../dist/features/cloud/account-session.js";
import { usageBytes, limitsFor, meterLabel } from "./docs/storage-limits.js";
import { listDocuments, libraryTitle, TITLE_MAX } from "./docs/library.js";
import Icon from "../components/docs/Icon.jsx";
import Modal from "../components/docs/Modal.jsx";
// SHEETS HOOK: NOX Sheets editor, its import dialog (CSV as sheet or mapped tasks) and icon.
import ImportDialog from "../components/sheets/SheetsImportDialog.jsx";
import SheetEditor from "../components/sheets/SheetEditor.jsx";
import { SharedSheets } from "../components/sheets/Live.jsx";
import SheetIcon from "../components/sheets/SheetIcon.jsx";
import FileIcon from "../components/docs/FileIcon.jsx";
import { newSheetNote } from "./sheets/create.js";
import { Breadcrumbs, NoteDialog } from "../components/docs/NoteDialog.jsx";
import DocEditor from "../components/docs/DocEditor.jsx";

export default function Docs() {
  const [params, setParams] = useSearchParams(), navigate = useNavigate();
  const noteId = params.get("note") || params.get("sheet"); // SHEETS HOOK: #/docs?sheet=ID
  const note = useWorkspace((s) => (noteId ? s.notes.find((n) => n.id === noteId) : null));
  const open = (id, kind) => setParams(id ? { [kind === "sheet" ? "sheet" : "note"]: id } : {}); // SHEETS HOOK: kind
  // A project's own document goes back to that project, not to the list of everything.
  const back = () => (note?.project ? navigate(`/project/${encodeURIComponent(note.project)}/docs`) : open(null));
  useEffect(() => {
    if (!note) return;
    update((d) => { d.recent = [{ kind: "note", id: note.id, openedAt: Date.now() }, ...(d.recent || []).filter((r) => !(r.kind === "note" && r.id === note.id))].slice(0, 50); });
  }, [note?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (noteId && !note) return <><Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Docs", href: "/docs" }, { label: "Document" }]} /><section className="empty-state"><h1>Document not found</h1><a href="/docs">Back to documents</a></section></>;
  if (note?.kind === "sheet") return <SheetEditor key={note.id} note={note} onBack={back} />; // SHEETS HOOK
  if (note) return <DocEditor key={note.id} note={note} onBack={back} />;
  return <Library open={open} />;
}

function Library({ open }) {
  const state = useWorkspace(), plan = accountPlan();
  const [query, setQuery] = useState(""), [dialog, setDialog] = useState(null), [drop, setDrop] = useState([]);
  const [qp, setQp] = useSearchParams();
  // Watches the address, so the header button also works when this page is already open.
  useEffect(() => { if (qp.get("import")) { setDialog({ type: "import" }); const n = new URLSearchParams(qp); n.delete("import"); setQp(n, { replace: true }); } }, [qp, setQp]);
  const docs = useMemo(() => listDocuments(state, query), [state, query]);
  const usage = useMemo(() => usageBytes(state), [state]);
  const { totalBytes } = limitsFor(plan);
  const create = () => {
    const id = crypto.randomUUID();
    update((d) => { d.notes.push({ id, clientMutationId: id, project: "", author: d.profile?.displayName || "You", title: "", body: "", createdAt: Date.now(), updatedAt: Date.now() }); });
    open(id);
  };
  const createSheet = () => { const id = crypto.randomUUID(); update((d) => { d.notes.push(newSheetNote(d, id)); }); open(id, "sheet"); }; // SHEETS HOOK
  const importing = (files = []) => { setDrop(files); setDialog({ type: "import" }); };
  const newButton = (cls) => <button className={`button ${cls}`} onClick={create}>{cls === "primary" ? <><FileIcon /> New document</> : "Create a document"}</button>;
  return (
    <div className="docs-library" onDragOver={(e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); }} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); importing([...e.dataTransfer.files]); } }}>
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Docs" }]} />
      <header className="page-heading"><div className="heading-row"><div><h1>Docs</h1><p>Personal and project documents, together.</p></div>
        <div className="document-library-actions">
          <span className="docs-meter" data-unlimited={!totalBytes} data-high={totalBytes ? usage / totalBytes > 0.9 : false}><strong id="docs-meter-label">{meterLabel(plan, usage)}</strong>
            {totalBytes ? <span className="docs-meter-bar" role="meter" aria-labelledby="docs-meter-label" aria-valuemin={0} aria-valuemax={totalBytes} aria-valuenow={usage}><i style={{ transform: `scaleX(${Math.max(usage / totalBytes, 0.01)})` }} /></span> : null}</span>
          <button className="button secondary" onClick={() => importing()}><Icon name="download" /> Import</button><button className="button secondary sx-new-sheet" aria-label="New sheet" title="New sheet" onClick={createSheet}><SheetIcon /><span>New sheet</span></button>{newButton("primary")}</div></div></header>
      <label className="search-field"><Icon name="search" /><input id="docs-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={120} placeholder="Find a document" aria-label="Search documents" /></label>
      <SharedSheets onOpen={(id) => open(id, "sheet")} />
      <section className="document-library-list" aria-label="Documents">
        {docs.length ? docs.map((n) => (
          <article key={n.id}>
            <button data-action="open-note" onClick={() => open(n.id, n.kind)}>{n.kind === "sheet" ? <SheetIcon className="sx-library-icon" /> : <FileIcon />}<span><strong>{libraryTitle(n)}</strong><small>{n.author || "You"}{n.visited ? " · Recently opened" : ""}</small></span></button>
            {n.project ? <a href={`/project/${encodeURIComponent(n.project)}/docs`}>{n.projectName}</a> : <span className="document-personal-scope">Personal</span>}
            <button className="icon-button note-manage-button" type="button" aria-label={`Actions for ${libraryTitle(n).slice(0, 90)}`} title="Document actions" onClick={() => setDialog({ type: "options", id: n.id })}><Icon name="more" /></button>
          </article>
        )) : <div className="empty-state"><h2>No documents yet</h2><p>Create a personal document here. A project is optional.</p>{newButton("secondary")}</div>}
      </section>
      {dialog?.type === "import" && <ImportDialog plan={plan} initialFiles={drop} onClose={() => setDialog(null)} onOpen={(id) => { setDialog(null); open(id, state.notes.find((n) => n.id === id)?.kind); }} />}
      {dialog && dialog.type !== "import" && <NoteDialog dialog={dialog} setDialog={setDialog} />}
    </div>
  );
}
