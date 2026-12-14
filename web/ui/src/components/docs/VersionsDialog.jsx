import { useMemo, useState } from "react";
import Modal from "./Modal.jsx";
import { useWorkspace } from "../../core/workspace.js";
import { versionsOf, versionText, diffWords, retentionFor } from "../../../../dist/features/doc-versions.js";
import { sanitizeDocumentHtml, plainDocumentHtml } from "../../../../dist/features/documents-sanitize.js";
import { currentPlan } from "../../../../dist/features/plans.js";

const when = (at) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
/** Old markup can come from another device, so it is sanitized again before it is shown or restored. */
export const versionHtml = (version) => {
  try { return version.html ? sanitizeDocumentHtml(version.html) : plainDocumentHtml(version.body); } catch { return plainDocumentHtml(versionText(version)); }
};

export default function VersionsDialog({ noteId, onRestore, onKeep, onClose }) {
  const note = useWorkspace((s) => s.notes.find((n) => n.id === noteId));
  const [selected, setSelected] = useState(""), [view, setView] = useState("changes"), [status, setStatus] = useState("");
  const versions = versionsOf(note), current = versions.find((v) => v.id === selected) || versions[0];
  const diff = useMemo(() => (current && note && view === "changes" ? diffWords(versionText(current), versionText(note)) : null), [current, note, view]);
  if (!note) return null;
  const rules = retentionFor(currentPlan().id);
  return (
    <Modal title="Version history" onClose={onClose}>
      <section className="versions">
        <p className="muted">Your plan keeps up to {rules.count} versions of a document for {rules.days} days. Comments are not included.</p>
        <button type="button" className="button secondary" onClick={() => setStatus(onKeep() ? "Version saved." : "Nothing has changed since the newest version.")}>Save current version</button>
        <p role="status" className="muted">{status}</p>
        {!versions.length && <p>No earlier versions yet. One is kept as you edit, and when you leave the document.</p>}
        {!!versions.length && <ul className="version-list">{versions.map((v) => (
          <li key={v.id}><button type="button" aria-pressed={v.id === current.id} onClick={() => setSelected(v.id)}><strong>{when(v.at)}</strong><span>{v.by}</span></button></li>
        ))}</ul>}
        {current && <>
          <div className="version-tabs" role="group" aria-label="How to show this version">
            <button type="button" className="button secondary" aria-pressed={view === "changes"} onClick={() => setView("changes")}>Changes since then</button>
            <button type="button" className="button secondary" aria-pressed={view === "version"} onClick={() => setView("version")}>This version</button>
          </div>
          {view === "version" && <div className="version-preview" dangerouslySetInnerHTML={{ __html: versionHtml(current) }} />}
          {view === "changes" && <div className="version-preview version-diff">
            {!diff && <p>This document is too large to compare. Open “This version” instead.</p>}
            {diff && !diff.some((part) => part.type !== "same") && <p>The text matches the current document. Formatting may differ.</p>}
            {diff?.some((part) => part.type !== "same") && diff.map((part, i) => part.type === "added" ? <ins key={i}>{part.text}</ins> : part.type === "removed" ? <del key={i}>{part.text}</del> : <span key={i}>{part.text}</span>)}
          </div>}
        </>}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>Close</button>
          {current && <button type="button" className="button primary" onClick={() => { const error = onRestore(current); if (error) setStatus(error); else onClose(); }}>Restore this version</button>}
        </div>
      </section>
    </Modal>
  );
}
