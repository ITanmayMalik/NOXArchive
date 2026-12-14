import { go } from "../../core/addresses.js";
import { useEffect, useMemo, useState } from "react";
import { demoActive } from "../../../../dist/features/cloud/account-session.js";
import { projectIcon } from "../../../../dist/features/project-create-data.js";
import { Modal } from "../project/legacy.jsx";
import { markupNodes } from "../projects/markup.js";
import { getWorkspace, update, useWorkspace } from "../../core/workspace.js";
import { selectAdapter } from "./github-adapter.js";
import { linkRepo, ownedProjects, projectRepo, repoUrl, unlinkRepo } from "./github-model.js";
import "./connections.css";

/** The one dialog behind every "Connect GitHub" button. Step 1 picks the project, step 2 connects the account and grants one repository. */
export default function ConnectGithubDialog({ projectId = "", onClose, selector = selectAdapter }) {
  const workspace = useWorkspace();
  const mine = useMemo(() => ownedProjects(workspace), [workspace]);
  const [pid, setPid] = useState(() => (mine.some((p) => p.id === projectId) ? projectId : mine[0]?.id || ""));
  const [step, setStep] = useState("project");
  const [conn, setConn] = useState(null); // { adapter, session, signin }
  const [repos, setRepos] = useState([]);
  const [pick, setPick] = useState("");
  const [filter, setFilter] = useState("");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const project = mine.find((p) => p.id === pid), existing = projectRepo(project);
  const sample = conn?.adapter.kind === "demo";

  const fail = (e) => setError(e instanceof Error && e.message ? e.message : "Something went wrong. Try again.");
  const goAccount = async (isReplace) => {
    setError(""); setBusy(true); setReplace(isReplace);
    try {
      const c = await selector({ demo: demoActive() });
      setConn(c); setStep("account");
      if (c.session.connected) { setRepos(c.session.repos); setPick(c.session.repos[0]?.fullName || ""); }
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  useEffect(() => { if (conn?.signin) setError("Sign in to NOX Archive before connecting GitHub."); }, [conn]);

  const connect = async () => {
    setError(""); setBusy(true);
    try {
      const r = await conn.adapter.connect(pid);
      if (r.redirect) { window.location.assign(r.redirect); return; }
      const list = await conn.adapter.repos();
      setConn({ ...conn, session: { connected: true, login: r.login, repos: list } }); setRepos(list); setPick(list[0]?.fullName || "");
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const attach = async () => {
    setError(""); setBusy(true);
    try {
      const rec = await conn.adapter.link(pid, pick);
      let result;
      update((ws) => { result = linkRepo(ws, pid, rec, { linkedBy: rec.linkedBy, replace: replace || !!existing, sample: sample || rec.sample === true, now: rec.linkedAt }); });
      if (!result.ok) { setError(result.error); return; }
      setDone({ fullName: rec.fullName, sample });
      setStep("done");
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const disconnect = async () => {
    setError(""); setBusy(true);
    try {
      const c = conn || (await selector({ demo: demoActive() }));
      await c.adapter.unlink(pid);
      let result; update((ws) => { result = unlinkRepo(ws, pid); });
      if (!result.ok) { setError(result.error); return; }
      setDone({ removed: true }); setStep("done");
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const shown = repos.filter((r) => r.fullName.toLowerCase().includes(filter.trim().toLowerCase()));
  const link = done?.fullName && !done.sample ? repoUrl(done.fullName) : "";
  const title = step === "done" ? (done?.removed ? "Repository disconnected" : "GitHub connected") : "Connect GitHub";

  return (
    <Modal title={title} onClose={onClose}>
      <div className="gh-dialog" data-gh-step={step}>
        {step !== "done" && <ol className="gh-steps" aria-label="Progress"><li aria-current={step === "project" ? "step" : undefined}>1. Project</li><li aria-current={step === "account" ? "step" : undefined}>2. GitHub account</li></ol>}
        {step === "project" && <>
          <h3>Which project should this repository belong to?</h3>
          <p className="muted">Each project can have one repository. Only projects you own are listed.</p>
          {mine.length === 0 ? <p className="gh-note" role="status">You do not own a project yet. Create a project first, then connect a repository.</p> :
            <div className="gh-project-list" role="radiogroup" aria-label="Project">{mine.map((p) => { const r = projectRepo(p); return (
              <label key={p.id} className="gh-project-option" data-selected={p.id === pid}>
                <input type="radio" name="gh-project" value={p.id} checked={p.id === pid} onChange={() => { setPid(p.id); setError(""); }} />
                {markupNodes(projectIcon(p))}<span className="gh-project-name">{p.name}</span>
                {r && <span className="gh-chip">{r.fullName}</span>}
              </label>); })}</div>}
          {existing && <div className="gh-note" role="status"><p><strong>{project.name}</strong> already has a repository: <strong>{existing.fullName}</strong>{existing.sample ? " (sample)" : ""}. A project can have one repository.</p>
            <div className="gh-row"><button type="button" className="button secondary" disabled={busy} onClick={() => goAccount(true)}>Change repository</button><button type="button" className="button secondary danger" disabled={busy} onClick={disconnect}>Disconnect</button></div></div>}
          <p role="alert" className="gh-error">{error}</p>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={() => document.getElementById("modal")?.close()}>Cancel</button>{!existing && <button type="button" className="button primary" disabled={!project || busy} onClick={() => goAccount(false)}>Continue</button>}</div>
        </>}
        {step === "account" && conn && <>
          <h3>Connect your GitHub account</h3>
          {sample && <p className="gh-badge gh-default gh-sample">Sample connection</p>}
          {sample && <p className="muted">GitHub sign-in is not switched on here, so this links the sample repository to <strong>{project?.name}</strong> to let you try the whole flow. Nothing is sent to GitHub.</p>}
          {!conn.session.connected ? <>
            <p>NOX Archive uses a read-only GitHub App. You choose exactly which repository to share on GitHub's own page. NOX can view, never change.</p>
            <p className="muted">NOX never asks for your GitHub password or a token.</p>
            <p role="alert" className="gh-error">{error}</p>
            <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setStep("project")}>Back</button><button type="button" className="button primary" disabled={busy || conn.signin} onClick={connect}>{sample ? "Use sample connection" : "Connect GitHub"}</button></div>
          </> : <>
            <p>Connected as <strong>@{conn.session.login}</strong>. Pick the repository to grant to <strong>{project?.name}</strong>. NOX can view, never change.</p>
            {repos.length > 6 && <label>Find a repository<input type="search" maxLength={100} value={filter} onChange={(e) => setFilter(e.target.value.slice(0, 100))} autoComplete="off" /></label>}
            {repos.length === 0 ? <p className="gh-note">No repositories were granted. Change which repositories NOX can see in your GitHub settings, then try again.</p> :
              <div className="gh-repo-list" role="radiogroup" aria-label="Repository">{shown.map((r) => (
                <label key={r.fullName} className="gh-project-option" data-selected={r.fullName === pick}><input type="radio" name="gh-repo" value={r.fullName} checked={r.fullName === pick} onChange={() => setPick(r.fullName)} /><span className="gh-project-name">{r.fullName}</span><span className="gh-chip">{r.visibility}</span></label>))}</div>}
            <p role="alert" className="gh-error">{error}</p>
            <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setStep("project")}>Back</button><button type="button" className="button primary" disabled={busy || !pick} onClick={attach}>{replace || existing ? "Change repository" : "Connect repository"}</button></div>
          </>}
        </>}
        {step === "done" && <>
          {done?.removed ? <p role="status">The repository was removed from <strong>{project?.name}</strong>. Nothing on GitHub was changed.</p> : <>
            <p role="status"><strong>{done.fullName}</strong> is now connected to <strong>{project?.name}</strong> (read-only).</p>
            {done.sample && <p className="gh-badge gh-default gh-sample">Sample connection</p>}
            {link && <p><a href={link} target="_blank" rel="noopener noreferrer">Open on GitHub <span className="sr-only">(opens in a new tab)</span></a></p>}</>}
          <div className="modal-actions"><button type="button" className="button secondary" onClick={() => document.getElementById("modal")?.close()}>Close</button>
            {!done?.removed && <button type="button" className="button primary" onClick={() => { document.getElementById("modal")?.close(); go(`/project/${encodeURIComponent(pid)}/development/graph`); }}>View development</button>}</div>
        </>}
      </div>
    </Modal>
  );
}
