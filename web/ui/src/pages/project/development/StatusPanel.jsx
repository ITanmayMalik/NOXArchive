import { useState } from "react";
import { startGithubConnection } from "./repository.js";

/** Legacy statusPanel(): section.gh-connect. Only the owner is offered the Connect button. */
export default function StatusPanel({ status, owner, onRetry }) {
  const [note, setNote] = useState("");
  const connect = <><button type="button" className="button primary" onClick={() => setNote(startGithubConnection().message)}>Connect GitHub</button><p className="muted" role="status">{note}</p></>;
  const body = {
    loading: <p className="gh-empty" role="status">Loading repository…</p>,
    signin: <><h3>Sign in to connect GitHub</h3><p>Connecting a repository needs a NOX account.</p></>,
    unavailable: owner ? <><h3>Connect a GitHub repository</h3><p>NOX only asks for read access to the one repository you choose. You and your team will see the commit graph, pull requests, issues and branches here. Nothing can be changed from NOX.</p>{connect}<p className="muted">GitHub sign-in is not switched on for this deployment yet. Open the demo workspace to see how it will look.</p></> : <><h3>No repository connected</h3><p>The project owner can connect a GitHub repository. Once they do, everyone on the project can see it here.</p></>,
    unlinked: owner ? <><h3>Link a repository</h3><p>Choose one repository for this project. Read-only access, public or private. Everyone on the project will be able to view it.</p>{connect}</> : <><h3>No repository connected</h3><p>Only the project owner can connect GitHub. Ask them to link a repository and it will appear here for everyone.</p></>,
    error: <><h3>GitHub could not be reached</h3><button type="button" className="button secondary" onClick={onRetry}>Try again</button></>,
  }[status];
  return status === "loading" ? body : <section className="gh-connect">{body}</section>;
}
