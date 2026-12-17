import { esc } from "../store.js";
import { profilePhoto } from "./profile.js";
import { PROJECT_ICON_IDS, resolveProjectIcon, projectIconSvg } from "./project-icons.js";
import {currentPlan,assertProjectCapacity,assertSeatCapacity} from "./plans.js";

export const PROJECT_ICONS = PROJECT_ICON_IDS;
const LEGACY_ICONS = ["✳", "◈", "◒", "▦", "⚑", "✦", "⌘", "◎"];
export const PROJECT_COLORS = ["violet", "indigo", "blue", "cyan", "teal", "green", "amber", "peach", "red", "rose", "brown", "gray"];

/** Returns bounded, unique names from actual local conversations. @param {object} state Workspace. @returns {string[]} Existing teammate names. */
export function projectTeammates(state) {
  return [...new Set((state.directs || []).map(item => typeof item.name === "string" ? item.name.trim() : "").filter(name => name && name !== "You"))];
}

/** Parses explicit email recipients without silently dropping invalid addresses or overflow. @param {string} input Comma, semicolon or whitespace-separated addresses. @returns {string[]} Normalized unique recipients. */
export function projectInviteEmails(input) {
  const values = [...new Set(String(input).split(/[\s,;]+/).filter(Boolean).map(value => value.toLowerCase()))];
  if (values.length > 1000) throw Error("Add up to 1,000 invitations in one batch.");
  for (const email of values) {
    if (email.length > 254 || !/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email)) throw Error(`Check this email address: ${email}`);
  }
  return values;
}

/** Validates a project draft against the current local workspace. @param {object} draft Form values. @param {object} state Current workspace. @returns {object} Safe project fields and pending recipient addresses. */
export function projectDraft(draft, state, plan=currentPlan()) {
  assertProjectCapacity(state,plan);
  const name = String(draft.name || "").trim(), description = String(draft.description || "").trim();
  if (!name || name.length > 80) throw Error("Enter a project name of 1 to 80 characters.");
  if (description.length > 240) throw Error("Keep the description within 240 characters.");
  const available = new Set(projectTeammates(state));
  const selected = [...new Set(draft.members || [])];
  if (selected.some(member => !available.has(member))) throw Error("Choose teammates who are in this workspace.");
  const emails=projectInviteEmails(draft.emails||"");if(!plan.invitations&&(emails.length||selected.length))throw Error("Your plan does not support inviting people. Upgrade to Premium or Business.");assertSeatCapacity(1+selected.length+emails.length,plan);
  return { name, description, members: ["You", ...selected], owner: "You", icon: resolveProjectIcon(draft.icon) || (LEGACY_ICONS.includes(draft.icon) ? draft.icon : PROJECT_ICONS[0]), color: PROJECT_COLORS.includes(draft.color) ? draft.color : "violet", iconPhoto: profilePhoto(draft.iconPhoto), emails };
}

/** Renders only validated decorative project identity markup. @param {object} project Project record. @returns {string} Safe icon badge HTML. */
export function projectIcon(project) {
  const photo = profilePhoto(project?.iconPhoto), color = PROJECT_COLORS.includes(project?.color) ? project.color : "violet";
  const id = resolveProjectIcon(project?.icon), legacy = LEGACY_ICONS.includes(project?.icon) ? project.icon : null;
  return `<span class="project-mark project-identity-icon ${color}" aria-hidden="true">${photo ? `<img src="${esc(photo)}" alt="" width="38" height="38">` : legacy ? esc(legacy) : projectIconSvg(id || PROJECT_ICONS[0])}</span>`;
}
