import { startGithubConnection } from "./repository.js";

/** Legacy statusPanel(): section.gh-connect. Only the owner is offered the Connect button. */
export default function StatusPanel({ status, owner, onRetry, projectId = "" }) {
  const connect = <button type="button" className="button primary" onClick={() => startGithubConnection(projectId)}>Connect GitHub</button>;
  const body = {
    loading: <p className="gh-empty" role="status">Loading repository…</p>,
    linked: <><h3>Repository connected</h3><p>One repository per project. Change it or disconnect it at any time; nothing on GitHub is touched.</p><button type="button" className="button secondary" onClick={() => startGithubConnection(projectId)}>Change or disconnect</button></>,
    signin: <><h3>Sign in to connect GitHub</h3><p>Connecting a repository needs a NOX account.</p></>,
    unavailable: owner ? <><h3>Connect a GitHub repository</h3><p>NOX only asks for read access to the one repository you choose. You and your team will see the commit graph, pull requests, issues and branches here. Nothing can be changed from NOX.</p>{connect}<p className="muted">GitHub sign-in is not switched on for this deployment yet: Connect GitHub uses a clearly labelled sample repository.</p></> : <><h3>No repository connected</h3><p>Only the project owner can connect a repository. Once they do, everyone on the project can see it here.</p></>,
    unlinked: owner ? <><h3>Link a repository</h3><p>Choose one repository for this project. Read-only access, public or private. Everyone on the project will be able to view it.</p>{connect}</> : <><h3>No repository connected</h3><p>Only the project owner can connect a repository.</p></>,
    error: <><h3>GitHub could not be reached</h3><button type="button" className="button secondary" onClick={onRetry}>Try again</button></>,
  }[status];
  return status === "loading" ? body : <section className="gh-connect">{body}</section>;
}
