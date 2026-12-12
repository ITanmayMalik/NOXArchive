import { documentScope } from "../../../../dist/features/personal-documents.js";
export const TITLE_MAX = 120;
/** Library row title: explicit title, else first body line (legacy behaviour), else author. */
export function libraryTitle(note) {
  return String(note.title || String(note.body || "").split("\n").find((l) => l.trim()) || note.author || "Empty document").slice(0, TITLE_MAX);
}
/** Editor heading: explicit title, else author (legacy). */
export const editorTitle = (note) => note.title || note.author || "Your document";
/** Documents ordered by recent visit then last edit, filtered by search. */
export function listDocuments(state, query = "") {
  const visits = new Map((state.recent || []).filter((r) => r.kind === "note").map((r) => [r.id, Number(r.openedAt) || 0]));
  const q = String(query).toLocaleLowerCase();
  return (state.notes || []).map((n) => ({ ...n, visited: visits.get(n.id) || 0, projectName: documentScope(state, n) }))
    .filter((n) => `${n.title || ""} ${n.author} ${n.body} ${n.projectName}`.toLocaleLowerCase().includes(q)).sort((a, b) => b.visited - a.visited);
}
