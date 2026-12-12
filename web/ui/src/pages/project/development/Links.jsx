import { useMemo, useState } from "react";
import { useProjectContext } from "../context.js";
import { removeLink } from "../actions.js";
import { Icon } from "../../../components/project/legacy.jsx";

const FIRST = 10, STEP = 20;
/** Legacy development links block (heading, list, empty state) with 10-then-20 paging. */
export default function Links() {
  const { project, workspace, openLink, announce } = useProjectContext();
  const [n, setN] = useState(FIRST);
  const links = useMemo(() => (workspace.developmentLinks || []).filter((l) => l.project === project.id).map((l) => { try { const u = new URL(l.url); return ["http:", "https:"].includes(u.protocol) && !u.username && !u.password ? { ...l, url: u.href, host: u.hostname } : null; } catch { return null; } }).filter(Boolean), [workspace.developmentLinks, project.id]);
  return (
    <>
      <div className="project-section-heading"><div><h2>Development</h2><p>Keep repositories, previews and technical links with your project.</p></div><button className="button primary" onClick={openLink}><Icon name="plus" /> Add link</button></div>
      {links.length ? <div className="project-development-links">{links.slice(0, n).map((l) => <article key={l.id}><Icon name="link" /><div><a href={l.url} target="_blank" rel="noopener noreferrer">{l.title || l.host}</a><p>{l.host}</p></div><button className="button secondary" aria-label={`Remove ${l.title || l.host}`} onClick={() => announce(removeLink(l.id), `Removed link “${l.title || l.host}”.`)}>Remove</button></article>)}</div>
        : <section className="project-workspace-empty"><span><Icon name="link" /></span><h3>No development links yet</h3><p>Add a repository, deployment or preview URL. Links are saved locally; no repository or deployment service is connected.</p></section>}
      {links.length > n ? <button type="button" className="button secondary gh-more" onClick={() => setN(n + STEP)}>See {Math.min(links.length - n, STEP)} more <span>({links.length - n} left)</span></button> : null}
    </>
  );
}
