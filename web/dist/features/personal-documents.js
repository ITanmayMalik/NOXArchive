export const PERSONAL_DOCUMENTS_ID = "personal-documents";

/** Recognizes the portable personal-document bucket without exposing it as a user project. @param {object} record Native workspace record. @returns {boolean} Whether this is personal document storage. */
export function isPersonalDocuments(record) {
  return (
    record?.id === PERSONAL_DOCUMENTS_ID &&
    record?.kind === "personal-documents"
  );
}

/** Resolves a note's visible scope independently of whether it belongs to a project. @param {object} state Workspace. @param {object} note Document. @returns {string} Human-readable scope. */
export function documentScope(state, note) {
  return note.project
    ? state.projects.find((project) => project.id === note.project)?.name ||
        "Project"
    : "Personal docs";
}
