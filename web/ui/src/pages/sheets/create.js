import { emptyData, toNote } from "./model.js";
/** A new, empty sheet document (stored as a note with kind "sheet"). */
export function newSheetNote(workspace, id) {
  const now = Date.now(), { rows, sheet } = toNote(emptyData());
  return { id, clientMutationId: id, project: "", author: workspace.profile?.displayName || "You", title: "Untitled sheet", body: "", kind: "sheet", rows, sheet, createdAt: now, updatedAt: now };
}
