import { canManageLocalProject } from "./cloud/project-ownership.js";

/** Built-in project role definitions ordered from highest to lowest privilege. */
export const PROJECT_ROLES = Object.freeze({
  owner: Object.freeze({
    id: "owner",
    label: "Owner",
    summary: "Full control of project settings, team, vault, and deletion.",
    view: true,
    edit: true,
    invite: true,
    manageVault: true,
    delete: true,
    mentionEveryone: true,
  }),
  admin: Object.freeze({
    id: "admin",
    label: "Admin",
    summary: "Can manage work, invite members, manage vault keys, and @everyone.",
    view: true,
    edit: true,
    invite: true,
    manageVault: true,
    delete: true,
    mentionEveryone: true,
  }),
  member: Object.freeze({
    id: "member",
    label: "Member",
    summary: "Can create and edit tasks, docs, sheets, and chat.",
    view: true,
    edit: true,
    invite: false,
    manageVault: false,
    delete: false,
    mentionEveryone: false,
  }),
  viewer: Object.freeze({
    id: "viewer",
    label: "Viewer",
    summary: "Read-only access to tasks, docs, sheets, and project chats.",
    view: true,
    edit: false,
    invite: false,
    manageVault: false,
    delete: false,
    mentionEveryone: false,
  }),
  client_guest: Object.freeze({
    id: "client_guest",
    label: "Client guest",
    summary: "External client view of project progress and discussions.",
    view: true,
    edit: false,
    invite: false,
    manageVault: false,
    delete: false,
    mentionEveryone: false,
  }),
});

/** Role IDs available per billing plan (Free: owner/member; Premium/Solo: +admin/viewer; Business: +client_guest + custom). */
export function availableRolesForPlan(planId = "free") {
  if (planId === "business") return ["owner", "admin", "member", "viewer", "client_guest"];
  if (planId === "premium" || planId === "solo") return ["owner", "admin", "member", "viewer"];
  return ["owner", "member"];
}

/** Whether custom role definitions are available on `planId`. */
export const canDefineCustomRoles = (planId = "free") => planId === "business";

/** Resolves a member's effective role id within `project`. */
export function memberRole(project, memberName = "You") {
  if (!project) return "member";
  const name = String(memberName || "").trim();
  const explicit = project.memberRoles?.[name];
  if (explicit && (PROJECT_ROLES[explicit] || project.customRoles?.[explicit])) return explicit;
  if (name === project.owner || (name === "You" && canManageLocalProject(project))) return "owner";
  const cloud = Array.isArray(project.cloudMembers) ? project.cloudMembers.find((m) => m.name === name) : null;
  if (cloud?.owner) return "owner";
  return "member";
}

/** Readable label for a role id (including Business custom role names). */
export function roleLabel(project, roleId) {
  if (project?.customRoles?.[roleId]?.label) return project.customRoles[roleId].label;
  return PROJECT_ROLES[roleId]?.label || "Member";
}

/** Evaluates a client-side permission check for `memberName` on `project`. */
export function canPerform(project, memberName, action) {
  const roleId = memberRole(project, memberName);
  const custom = project?.customRoles?.[roleId];
  const def = custom || PROJECT_ROLES[roleId] || PROJECT_ROLES.member;
  return Boolean(def?.[action]);
}
