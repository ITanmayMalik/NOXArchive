import { useCallback, useEffect, useState } from "react";
import { loadRepository } from "../../../../../dist/features/github/github-data.js";

import { useWorkspace } from "../../../core/workspace.js";
import { demoActive } from "../../../../../dist/features/cloud/account-session.js";
import { projectRepo } from "../../../components/connections/github-model.js";
import { sampleRepository } from "../../../../../dist/features/github/github-data.js";

const cache = new Map();
/** Decides where a project's repository comes from: sample link -> bundled sample; real link -> server; no link in demo or after disconnect -> unlinked. @param {object} project Workspace project (may be undefined). @param {Function} fetcher Server loader. @returns {Promise<object>} { status, data? }. */
export async function resolveRepository(project, fetcher = loadRepository) {
  const link = projectRepo(project);
  if (!link && (project?.githubRepo === null || demoActive())) return { status: "unlinked" };
  if (link?.sample) {
    const data = sampleRepository(), [owner, name] = link.fullName.split("/");
    return { status: "ready", data: { ...data, repo: { ...data.repo, owner, name, private: link.visibility === "private" } } };
  }
  return fetcher(project || { id: "" });
}
/** Loads a project's repository snapshot once per project and link. @returns {{result:object,reload:()=>void}} Status: loading | ready | signin | unavailable | unlinked | error. */
export function useRepository(projectId) {
  const project = useWorkspace((s) => s.projects.find((p) => p.id === projectId));
  const key = `${projectId}|${project?.githubRepo === null ? "off" : project?.githubRepo?.fullName || ""}|${project?.githubRepo?.sample ? "s" : ""}`;
  const [result, setResult] = useState(() => cache.get(key) || { status: "loading" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    const hit = cache.get(key);
    if (hit && nonce === 0) { setResult(hit); return; }
    setResult({ status: "loading" });
    resolveRepository(project ? { ...project, id: projectId } : { id: projectId }).then((r) => { cache.set(key, r); if (live) setResult(r); });
    return () => { live = false; };
  }, [key, nonce]);
  return { result, reload: useCallback(() => { cache.delete(key); setNonce((n) => n + 1); }, [key]) };
}

/** Opens the shared Connect GitHub dialog (same one as Account settings > Connections). @param {string} projectId Preselected project. */
export function startGithubConnection(projectId = "") { import("../../../components/connections/open.js").then((m) => m.openConnectGithub({ projectId })); }

export const ago = (ms) => { const m = (Date.now() - ms) / 60000; if (m < 60) return `${Math.max(1, Math.round(m))} min ago`; if (m < 1440) return `${Math.round(m / 60)} h ago`; const d = Math.round(m / 1440); return d === 1 ? "yesterday" : `${d} days ago`; };
