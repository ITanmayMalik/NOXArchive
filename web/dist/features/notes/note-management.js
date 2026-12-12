import {
  managedNote,
  noteLabel,
  relocateNote,
  removeNote,
  restoreNote,
} from "./note-management-data.js";
import {
  noteOptionsView,
  noteMoveView,
  noteDeleteView,
} from "./note-management-view.js";

/** Binds atomic note management independently of the document editor and persistence implementation. @param {object} host Storage, editor and UI callbacks. @returns {Function} Cleanup. */
export function bindNoteManagement(host) {
  const abort = new AbortController();
  let busy = false;
  /** Reports failures in the active dialog while preserving the saved document. @param {Error} error Failure. */
  function report(error) {
    const field = document.querySelector("#note-management-error");
    if (field && document.querySelector("#modal").open)
      field.textContent = error.message;
    else host.notice(error.message);
  }
  /** Commits a targeted mutation and rolls back its entire local frame if persistence rejects it. @param {Function} change State mutation. @returns {unknown} Mutation result. */
  function commit(change) {
    const state = host.getState(),
      before = structuredClone(state);
    try {
      const result = change(state);
      if (!host.save())
        throw Error("Could not save this change. Your document was kept.");
      return result;
    } catch (error) {
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, before);
      throw error;
    }
  }
  /** Safely flushes the live editor and rebinds it so opening or dismissing a dialog never disables editing. @returns {boolean} Flush result. */
  function prepare() {
    if (host.flush() === false) {
      host.notice("Save your changes before managing this document.");
      return false;
    }
    host.render();
    return true;
  }
  /** Wraps undo validation so the shared toast cannot claim a rejected reversal succeeded. @param {Function} change Targeted inverse. @returns {Function} Undo callback. */
  function undo(change) {
    return () => {
      try {
        change(host.getState());
        return true;
      } catch (error) {
        host.notice(error.message);
        return false;
      }
    };
  }
  /** Confirms a note deletion and offers a precise, durable restore action. @param {string} id Note ID. */
  function remove(id) {
    if (!prepare()) return;
    const state = host.getState(),
      note = managedNote(state, id),
      label = noteLabel(note),
      snapshot = commit((current) => removeNote(current, id));
    document.querySelector("#modal").close();
    if (location.hash.startsWith("#note/")) location.hash = "docs";
    else host.render();
    host.notice(
      `Deleted “${label}”.`,
      undo((current) => restoreNote(current, snapshot)),
      { label: "Restore document", done: `Restored “${label}”.` },
    );
  }
  /** Opens context-specific actions and requires a second activation for destructive operations. @param {MouseEvent} event Activation. */
  function click(event) {
    const button = event.target.closest?.(
      "[data-note-action],[data-note-projects]",
    );
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (button.hasAttribute("data-note-projects")) {
      document.querySelector("#modal").close();
      location.hash = "projects";
      return;
    }
    if (busy) return;
    busy = true;
    try {
      const { noteAction: action, noteId: id } = button.dataset;
      if (action === "confirm-delete") {
        remove(id);
        return;
      }
      if (!prepare()) return;
      const state = host.getState(),
        note = managedNote(state, id);
      host.dialog(
        action === "move"
          ? "Move document"
          : action === "delete"
            ? "Delete document?"
            : "Document actions",
        action === "move"
          ? noteMoveView(state, note)
          : action === "delete"
            ? noteDeleteView(note)
            : noteOptionsView(note),
      );
    } catch (error) {
      report(error);
    } finally {
      busy = false;
    }
  }
  /** Moves a record, preserving its identity and content; Undo reverses only its location. @param {SubmitEvent} event Move submission. */
  function submit(event) {
    if (event.target.id !== "note-move-form") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (busy) return;
    busy = true;
    try {
      const id = event.target.dataset.noteId,
        target = String(new FormData(event.target).get("project") || "");
      if (!prepare()) return;
      const state = host.getState(),
        note = managedNote(state, id),
        label = noteLabel(note),
        previous = commit((current) => relocateNote(current, id, target));
      document.querySelector("#modal").close();
      host.render();
      if (!previous) {
        host.notice("This document is already in that location.");
        return;
      }
      const destination = target
        ? state.projects.find((item) => item.id === target).name
        : "Personal docs";
      host.notice(
        `Moved “${label}” to ${destination}.`,
        undo((current) => {
          const note = managedNote(current, id);
          if ((note.project || "") !== target)
            throw Error(
              "This document was moved again. Its latest location was kept.",
            );
          relocateNote(current, id, previous.project);
          note.folder = previous.folder;
        }),
        {
          label: "Undo move",
          done: `Restored the previous location of “${label}”.`,
        },
      );
    } catch (error) {
      report(error);
    } finally {
      busy = false;
    }
  }
  document.addEventListener("click", click, {
    capture: true,
    signal: abort.signal,
  });
  document.addEventListener("submit", submit, {
    capture: true,
    signal: abort.signal,
  });
  return () => abort.abort();
}
