export const USERNAME = /^[a-z0-9][a-z0-9_]{2,23}$/;
/** Turns what was typed into the allowed form: lowercase, spaces and dashes become underscores. */
export const cleanUsername = (value) => String(value || "").toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "").replace(/^_+/, "").slice(0, 24);
/** Why a cleaned username cannot be used yet, or "" when its shape is fine. */
export function usernameProblem(name) {
  if (!name) return "3 to 24 letters, numbers or underscores";
  if (name.length < 3) return "At least 3 characters";
  return USERNAME.test(name) ? "" : "Start with a letter or number";
}
