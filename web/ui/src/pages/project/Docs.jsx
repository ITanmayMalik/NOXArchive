import FileIcon from "../../components/docs/FileIcon.jsx";
import { useNavigate } from "react-router-dom";
import { useProjectContext } from "./context.js";
import { toggleStar } from "./actions.js";
import { Icon } from "../../components/project/legacy.jsx";
import { useState } from "react";
import { update } from "../../core/workspace.js";
import { NoteDialog } from "../../components/docs/NoteDialog.jsx";
import { libraryTitle } from "../docs/library.js";
import { newSheetNote } from "../sheets/create.js";

/** Legacy documents(): file-style list with author attribution and sibling star controls. */
export default function Docs() {
  const { project, workspace } = useProjectContext(), navigate = useNavigate();
  const notes = workspace.notes.filter((n) => n.project === project.id);
  const [dialog, setDialog] = useState(null);
  const open = (id, kind) => navigate(`/docs?${kind === "sheet" ? "sheet" : "note"}=${encodeURIComponent(id)}`);
  const create = (kind) => {
    const id = crypto.randomUUID();
    update((d) => { d.notes.push(kind === "sheet" ? { ...newSheetNote(d, id), project: project.id } : { id, clientMutationId: id, project: project.id, author: d.profile?.displayName || "You", title: "", body: "", createdAt: Date.now(), updatedAt: Date.now() }); });
    open(id, kind);
  };
  return (
    <>
      <div className="project-section-heading"><div><h2>Documents</h2><p>Notes and documentation for this project.</p></div><div className="project-new-documents"><button className="button secondary" onClick={() => create("sheet")}><Icon name="plus" /> New spreadsheet</button><button className="button primary" onClick={() => create()}><Icon name="plus" /> New document</button></div></div>
      <section className="project-document-list" aria-label="Project documents"><div className="project-document-columns" aria-hidden="true"><span>Document</span><span>Owner</span><span>Type</span><span></span></div>
        {notes.map((note) => {
          const title = libraryTitle(note), author = note.author === "You" ? workspace.profile?.displayName || "You" : note.author, active = (workspace.starred || []).some((s) => s.kind === "note" && s.id === note.id);
          return (
            <div key={note.id} className="project-document-entry">
              <button className="project-document-open" onClick={() => open(note.id, note.kind)}><span className="project-document-name"><span className="jira-doc-icon"><FileIcon kind={note.kind} /></span><span><strong>{title}</strong><small>{(note.kind === "sheet" ? "" : note.body || "").replace(/\n/g, " ").slice(0, 125)}</small></span></span><span className="project-document-owner">{author}</span><span className="project-document-type">{note.kind === "sheet" ? "Spreadsheet" : "Document"}</span></button>
              <button className="project-star" aria-pressed={active} aria-label={`${active ? "Unstar" : "Star"} ${title}`} title={active ? "Remove from starred" : "Add to starred"} onClick={() => toggleStar("note", note.id)}>{active ? "★" : "☆"}</button>
              <button className="icon-button note-manage-button" type="button" aria-label={`Actions for ${title}`} title="Document actions" onClick={() => setDialog({ type: "options", id: note.id })}><Icon name="more" /></button>
            </div>
          );
        })}
        {!notes.length && <div className="project-workspace-empty"><h3>No documents yet</h3><p>Start a document or a spreadsheet for this project.</p></div>}</section>
      {dialog && <NoteDialog dialog={dialog} setDialog={setDialog} />}
    </>
  );
}
