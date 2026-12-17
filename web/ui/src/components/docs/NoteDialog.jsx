import { useWorkspace, update, getWorkspace } from "../../core/workspace.js";
import { libraryTitle, TITLE_MAX, listFolders, cleanFolderName, addFolder } from "../../pages/docs/library.js";
import Icon from "./Icon.jsx";
import Modal from "./Modal.jsx";
import HoldButton from "../HoldButton.jsx";
import "./note-dialog.css";

export function Breadcrumbs({ items, className = "page-breadcrumbs" }) {
  return <nav className={`${className} functional-breadcrumbs`} aria-label="Breadcrumb"><ol>{items.map((item, i) => <li key={i}>{i ? <span aria-hidden="true">/</span> : null}{item.href ? <a href={item.href}>{item.label}</a> : <span aria-current="page">{item.label}</span>}</li>)}</ol></nav>;
}

/** Rename / move / delete dialogs shared by the library rows and the editor's File menu. */
export function NoteDialog({ dialog, setDialog, onDeleted }) {
  const projects = useWorkspace((s) => s.projects).filter((p) => !p.cloudChatOnly), note = useWorkspace((s) => s.notes.find((n) => n.id === dialog.id));
  if (!note) return null;
  const label = libraryTitle(note), close = () => setDialog(null);
  const mode = dialog.type;
  const rename = (e) => { e.preventDefault(); const t = e.currentTarget.elements.title.value.trim().slice(0, TITLE_MAX); if (!t) return; update((d) => { const n = d.notes.find((x) => x.id === note.id); n.title = t; n.updatedAt = Date.now(); }); close(); };
  const move = (e) => { e.preventDefault(); const p = e.currentTarget.elements.project.value; update((d) => { const n = d.notes.find((x) => x.id === note.id); n.project = p; n.folder = ""; }); close(); };
  const file = (e) => {
    e.preventDefault();
    const fields = e.currentTarget.elements, path = cleanFolderName(fields.made.value) || fields.folder.value;
    update((d) => { const n = d.notes.find((x) => x.id === note.id); n.folder = path; if (path) addFolder(d, n.project || "", path); });
    close();
  };
  const remove = () => { update((d) => { d.notes = d.notes.filter((n) => n.id !== note.id); d.starred = (d.starred || []).filter((i) => !(i.kind === "note" && i.id === note.id)); d.recent = (d.recent || []).filter((i) => !(i.kind === "note" && i.id === note.id)); }); close(); onDeleted?.(); };
  return (
    <Modal title={mode === "options" ? "Document actions" : mode === "rename" ? "Rename document" : mode === "move" ? "Move to project" : mode === "folder" ? "Move to folder" : "Delete document"} onClose={close}>
      {mode === "options" && <section className="note-management"><p className="note-management-title">{label}</p><div className="note-management-options">
        <button type="button" onClick={() => setDialog({ ...dialog, type: "rename" })}><Icon name="note" /> Rename</button>
        <button type="button" onClick={() => setDialog({ ...dialog, type: "move" })}><Icon name="projects" /> Move to project</button>
        <button type="button" onClick={() => setDialog({ ...dialog, type: "folder" })}><Icon name="projects" /> Move to folder</button>
        <button type="button" className="danger" onClick={() => setDialog({ ...dialog, type: "delete" })}><Icon name="close" /> Delete document</button></div></section>}
      {mode === "rename" && <form className="note-management" onSubmit={rename}><label>Title<input name="title" required autoFocus maxLength={TITLE_MAX} defaultValue={note.title || label} /></label><p className="muted">Up to {TITLE_MAX} characters.</p>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancel</button><button className="button primary">Rename</button></div></form>}
      {mode === "move" && <form className="note-management" onSubmit={move}><label>Project<select name="project" defaultValue={note.project || ""}><option value="">Personal docs · No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancel</button><button className="button primary">Move</button></div></form>}
      {mode === "folder" && <form className="note-management" onSubmit={file}><label>Folder<select name="folder" defaultValue={note.folder || ""}><option value="">No folder</option>{listFolders(getWorkspace()).filter((f) => f.project === (note.project || "")).map((f) => <option key={f.key} value={f.path}>{f.path}</option>)}</select></label>
        <label>Or a new folder<input name="made" maxLength={60} /></label>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Cancel</button><button className="button primary">Move</button></div></form>}
      {mode === "delete" && <section className="note-management"><p>Delete <strong>{label}</strong>?</p><p className="muted">The document and its comments will be removed. Hold the button to delete.</p>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={close}>Keep document</button><HoldButton onConfirm={remove}>Hold to delete</HoldButton></div></section>}
    </Modal>
  );
}

