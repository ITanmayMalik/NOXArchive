import FileIcon from "../../components/docs/FileIcon.jsx";
import { useNavigate } from "react-router-dom";
import { useProjectContext } from "./context.js";
import { toggleStar } from "./actions.js";
import { Icon } from "../../components/project/legacy.jsx";

/** Legacy documents(): file-style list with author attribution and sibling star controls. */
export default function Docs() {
  const { project, workspace } = useProjectContext(), navigate = useNavigate();
  const notes = workspace.notes.filter((n) => n.project === project.id);
  const open = () => navigate("/docs");
  return (
    <>
      <div className="project-section-heading"><div><h2>Documents</h2><p>Notes and documentation for this project.</p></div><button className="button primary" onClick={open}><Icon name="plus" /> Write a note</button></div>
      <section className="project-document-list" aria-label="Project documents"><div className="project-document-columns" aria-hidden="true"><span>Document</span><span>Owner</span><span>Type</span><span></span></div>
        {notes.map((note) => {
          const title = note.body?.split("\n")[0] || note.author || "Untitled document", author = note.author === "You" ? workspace.profile?.displayName || "You" : note.author, active = (workspace.starred || []).some((s) => s.kind === "note" && s.id === note.id);
          return (
            <div key={note.id} className="project-document-entry">
              <button className="project-document-open" onClick={open}><span className="project-document-name"><span className="jira-doc-icon"><FileIcon kind={note.kind} /></span><span><strong>{title}</strong><small>{(note.body || "").replace(/\n/g, " ").slice(0, 125)}</small></span></span><span className="project-document-owner">{author}</span><span className="project-document-type">Document</span></button>
              <button className="project-star" aria-pressed={active} aria-label={`${active ? "Unstar" : "Star"} ${title}`} title={active ? "Remove from starred" : "Add to starred"} onClick={() => toggleStar("note", note.id)}>{active ? "★" : "☆"}</button>
              <button className="icon-button note-manage-button" type="button" aria-label={`Actions for ${title}`} title="Document actions" onClick={open}><Icon name="more" /></button>
            </div>
          );
        })}
        {!notes.length && <div className="project-workspace-empty"><h3>No documents yet</h3><p>Choose Write a note to start a body-only project document.</p></div>}</section>
    </>
  );
}
