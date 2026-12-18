import { calendarDate } from "../pages/calendar/calendarModel.js";

/**
 * Builds a portable JSON archive of a workspace or a single project.
 * Always free on every plan (Guest through Business / Solo). Never exports decrypted or encrypted vault keys.
 * @param {object} state Workspace snapshot.
 * @param {{ projectId?: string|null }} [options] Optional single-project scope.
 * @returns {object} Serializable archive payload.
 */
export function buildWorkspaceExport(state, { projectId = null } = {}) {
  const s = state || {};
  const list = (v) => (Array.isArray(v) ? v : []);
  const projects = projectId
    ? list(s.projects).filter((p) => p?.id === projectId)
    : list(s.projects).filter((p) => !p?.cloudChatOnly);
  const projectIds = new Set(projects.map((p) => p.id));

  const tasks = list(s.tasks).filter((t) => (!projectId ? true : t?.project === projectId));
  const sprints = list(s.sprints).filter((sp) => (!projectId ? true : sp?.project === projectId));
  const notes = list(s.notes).filter((n) => (!projectId ? true : n?.project === projectId));
  const messages = list(s.messages).filter((m) => {
    if (!m || m.hiddenForYou || m.unsentAt) return false;
    return projectId ? m.channel === projectId : projectIds.has(m.channel) || !m.channel;
  });

  const stripSecrets = (proj) => {
    if (!proj || typeof proj !== "object") return proj;
    const { vault, webVaultDevice, ...safe } = proj;
    return safe;
  };

  return {
    format: "nox-archive-export-v1",
    exportedAt: new Date().toISOString(),
    scope: projectId ? { type: "project", projectId } : { type: "workspace" },
    profile: { displayName: s.profile?.displayName || "You" },
    projects: projects.map(stripSecrets),
    tasks,
    sprints,
    notes,
    messages,
    vaultNotice: "Encrypted vault secrets are excluded from plain workspace archives. Unlock the Vault tab inside a project to export .env.",
  };
}

/** Downloads a portable workspace or project JSON archive in the browser. */
export function downloadWorkspaceExport(state, { projectId = null } = {}) {
  const payload = buildWorkspaceExport(state, { projectId });
  const projName = projectId ? payload.projects[0]?.name || "project" : "workspace";
  const slug = String(projName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "archive";
  const day = calendarDate(new Date());
  const filename = `nox-archive-${slug}-${day}.json`;
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, bytes: blob.size };
}
