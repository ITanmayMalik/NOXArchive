import { fresh } from "../../core/fresh-chunk.js";
import { lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { useProjectContext } from "./context.js";
import { useRepository } from "./development/repository.js";
import StatusPanel from "./development/StatusPanel.jsx";

// Each sub-view is its own chunk, fetched when its tab is first opened.
const Graph = lazy(fresh(() => import("./development/Graph.jsx")));
const Lists = lazy(fresh(() => import("./development/Lists.jsx")));
const Links = lazy(fresh(() => import("./development/Links.jsx")));
const TABS = [["graph", "Graph"], ["pulls", "Pull requests"], ["issues", "Issues"], ["branches", "Branches"], ["commits", "Commits"], ["links", "Links"], ["connect", "Connect"]];

/** Legacy .gh-root: tab bar, links block, body. "Connect" (owner only) is the new entry point for the GitHub connection. */
export default function Development({ sub }) {
  const { project, base } = useProjectContext(), navigate = useNavigate();
  const owner = canManageLocalProject(project), { result, reload } = useRepository(project.id);
  const ready = result.status === "ready", d = result.data;
  const available = TABS.filter(([k]) => k !== "connect" || owner), tab = available.some(([k]) => k === sub) ? sub : "graph";
  const count = (k) => (!ready ? "" : k === "pulls" ? d.pulls.filter((p) => p.state === "open").length : k === "issues" ? d.issues.filter((i) => i.state === "open").length : k === "branches" ? d.branches.length : k === "commits" ? d.commits.length : "");
  const go = (k) => navigate(`${base}/development/${k}`, { replace: true });
  const onKey = (e) => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s) return; e.preventDefault(); const i = available.findIndex(([k]) => k === tab), n = available[(i + s + available.length) % available.length][0]; go(n); requestAnimationFrame(() => document.querySelector(`[data-gh-tab="${n}"]`)?.focus()); };
  const line = ready ? <p className="gh-repo-line">{d.sample ? <><span className="gh-badge gh-default">Sample repository</span> </> : null}<strong>{d.repo.owner}/{d.repo.name}</strong> · {d.repo.private ? "private" : "public"} · read-only</p> : null;
  let body = null;
  if (tab === "connect") body = <>{line}<StatusPanel status={ready ? "linked" : result.status} owner onRetry={reload} projectId={project.id} /></>;
  else if (tab !== "links") body = !ready ? <StatusPanel status={result.status} owner={owner} onRetry={reload} projectId={project.id} /> : <>{line}{tab === "graph" ? <Graph data={d} projectId={project.id} /> : <Lists kind={tab} data={d} />}</>;
  return (
    <div className="gh-root" data-gh-project={project.id} data-gh-owner={owner ? "1" : "0"}>
      <div className="gh-tabs" role="tablist" aria-label="Development views" onKeyDown={onKey}>{available.map(([k, l]) => { const n = count(k); return <button key={k} type="button" role="tab" aria-selected={k === tab} tabIndex={k === tab ? 0 : -1} data-gh-tab={k} onClick={() => go(k)}>{l}{n !== "" ? <span>{n}</span> : null}</button>; })}</div>
      <div data-gh-links hidden={tab !== "links"}>{tab === "links" ? <Suspense fallback={null}><Links /></Suspense> : null}</div>
      <div className="gh-body"><Suspense fallback={<p className="gh-empty" role="status">Loading…</p>}>{body}</Suspense></div>
    </div>
  );
}
