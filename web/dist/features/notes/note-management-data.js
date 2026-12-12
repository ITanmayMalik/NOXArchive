import { canManageLocalProject } from "../cloud/project-ownership.js";
import { isPersonalDocuments } from "../personal-documents.js";

/** Finds an editable note within this account's own document storage. @param {object} state Workspace. @param {string} id Note ID. @returns {object} Current note. */
export function managedNote(state, id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note) throw Error("This document is no longer available.");
  if (
    note.project &&
    !canManageLocalProject(
      state.projects.find((item) => item.id === note.project),
    )
  )
    throw Error(
      "This project is read-only here. Ask its owner to manage the document.",
    );
  return note;
}
/** Provides a concise document label independent of its author or project. @param {object} note Document. @returns {string} Human-readable label. */
export function noteLabel(note) {
  return String(
    note.sourceName ||
      note.body?.split("\n").find((line) => line.trim()) ||
      note.author ||
      "Untitled document",
  )
    .trim()
    .slice(0, 90);
}
/** Lists writable project destinations; chat-only memberships cannot receive private documents. @param {object} state Workspace. @returns {Array<object>} Owned projects. */
export function noteDestinations(state) {
  return state.projects.filter(canManageLocalProject);
}
/** Moves a complete record atomically without copying it or changing passage offsets. @param {object} state Workspace. @param {string} id Note ID. @param {string} project Destination ID, or empty for personal docs. @returns {object|null} Undo location, or null when unchanged. */
export function relocateNote(state, id, project) {
  const note = managedNote(state, id);
  if (project && !noteDestinations(state).some((item) => item.id === project))
    throw Error("Choose an available project that you can manage.");
  if ((note.project || "") === project) return null;
  const previous = { project: note.project || "", folder: note.folder || "" };
  note.project = project;
  note.folder = "";
  return previous;
}
/** Removes one note and its shortcuts while capturing enough data for a precise restore. @param {object} state Workspace. @param {string} id Note ID. @returns {object} Deleted record and metadata. */
export function removeNote(state, id) {
  const note = managedNote(state, id),
    index = state.notes.findIndex((item) => item.id === id),
    parent = state.nativeDocument?.projects?.find((item) =>
      note.project ? item.id === note.project : isPersonalDocuments(item),
    ),
    native = parent?.notes?.find((item) => item.id === id);
  const snapshot = {
    note: structuredClone(note),
    index,
    native: native ? structuredClone(native) : null,
    starred: (state.starred || []).filter(
      (item) => item.kind === "note" && item.id === id,
    ),
    recent: (state.recent || []).filter(
      (item) => item.kind === "note" && item.id === id,
    ),
  };
  state.notes.splice(index, 1);
  for (const key of ["starred", "recent"])
    if (state[key])
      state[key] = state[key].filter(
        (item) => item.kind !== "note" || item.id !== id,
      );
  return snapshot;
}
/** Restores a deleted note without overwriting a replacement or dropping native-only metadata. @param {object} state Workspace. @param {object} snapshot Deleted record. @returns {void} Restored state. */
export function restoreNote(state, snapshot) {
  const { note } = snapshot;
  if (state.notes.some((item) => item.id === note.id))
    throw Error(
      "A document with this ID already exists. Its current copy was kept.",
    );
  if (
    note.project &&
    !noteDestinations(state).some((item) => item.id === note.project)
  )
    throw Error(
      "The original project is unavailable. The document cannot be restored there.",
    );
  state.notes.splice(
    Math.min(snapshot.index, state.notes.length),
    0,
    structuredClone(note),
  );
  for (const key of ["starred", "recent"])
    state[key] = [...(state[key] || []), ...structuredClone(snapshot[key])];
  const parent = state.nativeDocument?.projects?.find((item) =>
    note.project ? item.id === note.project : isPersonalDocuments(item),
  );
  if (
    parent &&
    snapshot.native &&
    !parent.notes?.some((item) => item.id === note.id)
  ) {
    parent.notes ||= [];
    parent.notes.push(structuredClone(snapshot.native));
  }
}
