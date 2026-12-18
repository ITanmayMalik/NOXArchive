export const USERNAME_MIN = 4;
export const USERNAME_MAX = 24;
export const USERNAME = /^[a-z0-9][a-z0-9_]{3,23}$/;
/** Names that look official or could be used to impersonate NOX Archive or its staff. */
const RESERVED = ["admin", "administrator", "root", "support", "staff", "moderator", "mod", "system", "official", "security", "help", "owner", "nox", "noxarchive", "noxteam", "team", "billing", "abuse", "postmaster", "webmaster", "hostmaster", "api", "www", "mail", "email", "null", "undefined", "everyone", "here", "channel", "anonymous", "guest", "you", "me", "test", "demo"];
/** Slurs and abusive words that must never appear inside a name. */
const BLOCKED = ["nigger", "nigga", "faggot", "fuck", "shit", "cunt", "bitch", "whore", "rapist", "nazi", "hitler", "kkk", "pedo", "isis", "asshole", "dickhead", "retard"];
const squash = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/\$/g, "s");
/** Whether a name is reserved, impersonating, or abusive, ignoring case, spacing and look-alike digits. */
export function nameBlocked(value) {
  const flat = squash(value);
  return RESERVED.includes(flat) || BLOCKED.some((word) => flat.includes(word));
}
/** Turns what was typed into the saved form: uppercase becomes lowercase so a name is unique in any case, spaces and dashes become underscores. */
export const cleanUsername = (value) => String(value || "").toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "").replace(/^_+/, "").slice(0, USERNAME_MAX);
/** Why a cleaned username cannot be used yet, or "" when it is fine. */
export function usernameProblem(name) {
  if (!name) return `${USERNAME_MIN} to ${USERNAME_MAX} letters, numbers or underscores`;
  if (name.length < USERNAME_MIN) return `At least ${USERNAME_MIN} characters`;
  if (!USERNAME.test(name)) return "Start with a letter or number";
  if (nameBlocked(name)) return "Please choose a different name";
  return "";
}
/** Why a display name cannot be used, or "" when it is fine: 4 to 40 letters, numbers, spaces, dots, dashes, apostrophes or underscores. */
export function displayNameProblem(value) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (name.length < 4) return "Your name needs at least 4 characters.";
  if (name.length > 40) return "Keep your name to 40 characters or fewer.";
  if (!/^[\p{L}\p{N} ._'’-]+$/u.test(name)) return "Use letters, numbers, spaces, dots, dashes or apostrophes only.";
  if (nameBlocked(name)) return "Please choose a different name.";
  return "";
}
