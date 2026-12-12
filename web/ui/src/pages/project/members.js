// Pure membership helpers. The member COUNT is always derived from the project's unique members; it is never stored or incremented.
const nameOf = (member) => (typeof member === "string" ? member : member?.name ?? "");
const keyOf = (member) => String(typeof member === "string" ? member : member?.id ?? member?.name ?? "").trim().toLowerCase();

/** @param {object} project Project record. @returns {string} Owner name. */
export const ownerName = (project) => project?.owner || "You";

/** Removes duplicates by id (or name when there is no id), case-insensitively, keeping first occurrence order. @param {Array<string|object>} list Members. @returns {Array<string|object>} Unique members. */
export function uniqueMembers(list) {
  const seen = new Set();
  return (list || []).filter((member) => {
    const key = keyOf(member);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The single source of truth for who is on a project: the owner first, then every other unique member. @param {object} project Project record. @returns {Array<string|object>} Members. */
export const projectMembers = (project) => uniqueMembers([ownerName(project), ...(project?.members || [])]);

/** @param {object} project Project record. @returns {number} Exact number of unique members. */
export const memberCount = (project) => projectMembers(project).length;

/** Adds people, ignoring anyone already on the project. Mutates the draft and normalises its list. @param {object} project Draft project. @param {Array<string|object>} people People to add. @returns {object} The project. */
export function addMembers(project, people) {
  project.members = uniqueMembers([ownerName(project), ...(project.members || []), ...people]);
  return project;
}

/** Removes people by name or id; the owner can never be removed. @param {object} project Draft project. @param {Array<string|object>} people People to remove. @returns {object} The project. */
export function removeMembers(project, people) {
  const drop = new Set(people.map(keyOf));
  drop.delete(keyOf(ownerName(project)));
  project.members = uniqueMembers([ownerName(project), ...(project.members || [])]).filter((member) => !drop.has(keyOf(member)));
  return project;
}

/** Removes everybody except the owner. @param {object} project Draft project. @returns {object} The project. */
export const removeAllMembers = (project) => removeMembers(project, projectMembers(project));

export { nameOf as memberName, keyOf as memberKey };
