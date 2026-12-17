import { useNavigate } from "react-router-dom";
import { documentScope } from "../../../../dist/features/personal-documents.js";
import FileIcon from "../docs/FileIcon.jsx";

/** Legacy note-link button for a recent or listed document. */
export default function DocumentLink({ note, state }) {
  const navigate = useNavigate();
  return (
    <button className="note-link" data-action="open-note" data-id={note.id} onClick={() => navigate(`/note/${encodeURIComponent(note.id)}`)}>
      <span className="note-symbol"><FileIcon kind={note.kind} /></span>
      <span>
        <strong>{(note.body ?? "").split("\n")[0] || "Empty note"}</strong>
        <small>{note.author} · {documentScope(state, note)}</small>
      </span>
    </button>
  );
}
