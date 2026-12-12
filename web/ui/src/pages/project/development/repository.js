import { useCallback, useEffect, useState } from "react";
import { loadRepository } from "../../../../../dist/features/github/github-data.js";

const cache = new Map();
/** Loads a project's repository snapshot once per project (demo mode gets the sample repository). @returns {{result:object,reload:()=>void}} Status: loading | ready | signin | unavailable | unlinked | error. */
export function useRepository(projectId) {
  const [result, setResult] = useState(() => cache.get(projectId) || { status: "loading" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    const hit = cache.get(projectId);
    if (hit && nonce === 0) { setResult(hit); return; }
    setResult({ status: "loading" });
    loadRepository({ id: projectId }).then((r) => { cache.set(projectId, r); if (live) setResult(r); });
    return () => { live = false; };
  }, [projectId, nonce]);
  return { result, reload: useCallback(() => { cache.delete(projectId); setNonce((n) => n + 1); }, [projectId]) };
}

/** Placeholder for the future GitHub connection flow; for now it only reports that connecting is not switched on. */
export function startGithubConnection() { return { started: false, message: "GitHub connection is coming soon. Nothing was changed." }; }

export const ago = (ms) => { const m = (Date.now() - ms) / 60000; if (m < 60) return `${Math.max(1, Math.round(m))} min ago`; if (m < 1440) return `${Math.round(m / 60)} h ago`; const d = Math.round(m / 1440); return d === 1 ? "yesterday" : `${d} days ago`; };
