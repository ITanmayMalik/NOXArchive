import { useState } from "react";
import { ago } from "./repository.js";
import { Person } from "./Lists.jsx";

/** Everything about the picked commit: who, where, when and which files changed (names and counts, no diffs). */
export default function CommitDetail({ commit, main }) {
  const [copied, setCopied] = useState("");
  if (!commit) return <div className="gh-commit-detail" role="status" aria-live="polite">Hover a commit for a summary, or select it to see everything that changed.</div>;
  const files = commit.files ?? [];
  const copy = () => navigator.clipboard?.writeText(commit.sha).then(() => setCopied(commit.sha)).catch(() => {});
  return (
    <div className="gh-commit-detail" role="status" aria-live="polite">
      <strong>{commit.message}</strong>
      <p><Person login={commit.author.login} /> ({commit.author.name}) · {commit.branch} · {ago(commit.date)} · {new Date(commit.date).toLocaleString()}
        {commit.merge ? " · merge commit" : null}{commit.direct && commit.branch === main ? <> · <b className="gh-direct-note">pushed directly to {main}</b></> : null}</p>
      <p className="gh-sha"><code>{commit.sha}</code><button type="button" className="button secondary" onClick={copy}>{copied === commit.sha ? "Copied" : "Copy ID"}</button></p>
      {commit.stats ? <>
        <h4>{files.length} {files.length === 1 ? "file" : "files"} changed · <b className="gh-add">+{commit.stats.additions}</b> <b className="gh-del">-{commit.stats.deletions}</b> lines</h4>
        <ul className="gh-files">{files.map((f) => <li key={f.path}>
          <code>{f.path}</code>
          <span><b className="gh-add">+{f.additions}</b> <b className="gh-del">-{f.deletions}</b></span>
          <small>{f.lines} lines now · {f.previous ? `last changed before by ${f.previous}` : "new file"}</small>
        </li>)}</ul>
      </> : <p className="muted">Line and file counts are not available for this commit.</p>}
    </div>
  );
}
