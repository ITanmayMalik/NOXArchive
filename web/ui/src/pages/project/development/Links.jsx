import { useMemo, useState } from "react";
import { useProjectContext } from "../context.js";
import { removeLink } from "../actions.js";
import { documentImages } from "./document-images.js";
import { Icon } from "../../../components/project/legacy.jsx";

const FIRST = 10, STEP = 20;
/** Legacy development links block (heading, list, empty state) with 10-then-20 paging. */
export default function Links() {
  const { project, workspace, openLink, announce } = useProjectContext();
  const [n, setN] = useState(FIRST);
  const links = useMemo(() => (workspace.developmentLinks || []).filter((l) => l.project === project.id).map((l) => { try { const u = new URL(l.url); return ["http:", "https:"].includes(u.protocol) && !u.username && !u.password ? { ...l, url: u.href, host: u.hostname } : null; } catch { return null; } }).filter(Boolean), [workspace.developmentLinks, project.id]);
  const images = useMemo(() => documentImages(workspace.notes, project.id), [workspace.notes, project.id]);
  const [shown, setShown] = useState(FIRST);
  return (
    <>
      <div className="project-section-heading"><div><h2>Development</h2><p>Keep repositories, previews and technical links with your project.</p></div><button className="button primary" onClick={openLink}><Icon name="plus" /> Add link</button></div>
      {links.length ? <div className="project-development-links">{links.slice(0, n).map((l) => <article key={l.id}><Icon name="link" /><div><a href={l.url} target="_blank" rel="noopener noreferrer">{l.title || l.host}</a><p>{l.host}</p></div><button className="button secondary" aria-label={`Remove ${l.title || l.host}`} onClick={() => announce(removeLink(l.id), `Removed link “${l.title || l.host}”.`)}>Remove</button></article>)}</div>
        : images.length ? null : <section className="project-workspace-empty"><span><Icon name="link" /></span><h3>No development links yet</h3><p>Add a repository, deployment or preview URL. Links are saved locally; no repository or deployment service is connected.</p></section>}
      {links.length > n ? <button type="button" className="button secondary gh-more" onClick={() => setN(n + STEP)}>See {Math.min(links.length - n, STEP)} more <span>({links.length - n} left)</span></button> : null}
      {images.length ? <>
        <h3>Images from documents</h3>
        <div className="project-development-links">{images.slice(0, shown).map((image, i) => <article key={image.src}>
          <img src={image.src} alt="" width="72" height="54" style={{ objectFit: "cover", borderRadius: 6 }} />
          <div><a href={`/note/${encodeURIComponent(image.noteId)}`}>{image.title}</a><p>In a project document</p></div>
          <a className="button secondary" href={image.src} download={`document-image-${i + 1}.${image.type}`}>Download</a>
        </article>)}</div>
        {images.length > shown ? <button type="button" className="button secondary gh-more" onClick={() => setShown(shown + STEP)}>See more <span>({images.length - shown} left)</span></button> : null}
      </> : null}
    </>
  );
}
