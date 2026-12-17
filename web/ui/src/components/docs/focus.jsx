import { useEffect, useState } from "react";

const KEY = "nox-editor-nav";
const stored = () => { try { return localStorage.getItem(KEY) === "open"; } catch { return false; } };

/**
 * Editors take the whole window: the sidebar and top bar stay tucked away until asked for.
 * Legacy CSS keys the document chrome off body[data-view="note"]; the shell sets "docs" for the route, so hold "note" while mounted.
 */
export function useEditorView() {
  const [navOpen, setNavOpen] = useState(stored);
  useEffect(() => {
    const set = () => { if (document.body.dataset.view !== "note") document.body.dataset.view = "note"; };
    const observer = new MutationObserver(set); set(); observer.observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
    return () => { observer.disconnect(); document.body.dataset.view = "docs"; };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("editor-nav-open", navOpen);
    try { localStorage.setItem(KEY, navOpen ? "open" : "closed"); } catch { /* private mode */ }
    window.dispatchEvent(new Event("resize")); // the sheet measures the space left for its grid
    return () => document.body.classList.remove("editor-nav-open");
  }, [navOpen]);
  return [navOpen, () => setNavOpen((open) => !open)];
}

export function NavToggle({ open, onToggle }) {
  const label = open ? "Hide navigation" : "Show navigation";
  return (
    <button type="button" className="editor-nav-toggle" aria-pressed={open} aria-label={label} title={label} onClick={onToggle}>
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" /><path d="M7.5 3.5v13" /></svg>
    </button>
  );
}
