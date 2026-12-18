import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import "./docs/docs-extra.css";
import { useWorkspace, getWorkspace, update } from "../core/workspace.js";
import SheetEditor from "../components/sheets/SheetEditor.jsx";
import { Breadcrumbs } from "../components/docs/NoteDialog.jsx";
import DocsLibrary from "./docs/DocsLibrary.jsx";
import DocEditor from "../components/docs/DocEditor.jsx";

export default function Docs() {
  const [params, setParams] = useSearchParams(), navigate = useNavigate();
  const noteId = params.get("note") || params.get("sheet"); // SHEETS HOOK: #/docs?sheet=ID
  const note = useWorkspace((s) => (noteId ? s.notes.find((n) => n.id === noteId) : null));
  const open = (id, kind) => setParams(id ? { [kind === "sheet" ? "sheet" : "note"]: id } : {}); // SHEETS HOOK: kind
  // A project's own document goes back to that project, not to the list of everything.
  const back = () => (note?.project ? navigate(`/project/${encodeURIComponent(note.project)}/docs`) : setParams(note?.folder ? { folder: note.folder } : {}));
  useEffect(() => {
    if (!getWorkspace().onboarding?.steps?.docs) {
      update((d) => { d.onboarding ||= {}; d.onboarding.steps ||= {}; d.onboarding.steps.docs = true; });
    }
  }, []);
  useEffect(() => {
    if (!note) return;
    update((d) => { d.recent = [{ kind: "note", id: note.id, openedAt: Date.now() }, ...(d.recent || []).filter((r) => !(r.kind === "note" && r.id === note.id))].slice(0, 50); });
  }, [note?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (noteId && !note) return <><Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Docs", href: "/docs" }, { label: "Document" }]} /><section className="empty-state"><h1>Document not found</h1><a href="/docs">Back to documents</a></section></>;
  if (note?.kind === "sheet") return <SheetEditor key={note.id} note={note} onBack={back} />; // SHEETS HOOK
  if (note) return <DocEditor key={note.id} note={note} onBack={back} />;
  return <DocsLibrary open={open} />;
}
