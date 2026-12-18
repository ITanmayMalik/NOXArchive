import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";

const BROKEN_KEY = "nox.brokenRoutes.v1";

/** Logs missing client routes locally so broken links can be inspected or reported from Help. */
export function recordBrokenRoute(path) {
  try {
    const clean = String(path || "").slice(0, 240);
    if (!clean) return;
    const prev = JSON.parse(localStorage.getItem(BROKEN_KEY) || "[]");
    const list = Array.isArray(prev) ? prev : [];
    const next = [{ path: clean, at: Date.now() }, ...list.filter((r) => r?.path !== clean)].slice(0, 50);
    localStorage.setItem(BROKEN_KEY, JSON.stringify(next));
  } catch { /* ignore private browsing */ }
}

/** Real 404 screen for unrecognized paths instead of silently redirecting home. */
export default function NotFound() {
  const { pathname, search } = useLocation();
  const fullPath = `${pathname}${search || ""}`;
  useEffect(() => {
    const prev = document.title;
    document.title = "Page not found | NOX Archive";
    recordBrokenRoute(fullPath);
    console.warn("[NOX 404]", fullPath);
    return () => { document.title = prev; };
  }, [fullPath]);
  return (
    <section className="empty-state" aria-labelledby="not-found-title">
      <p className="eyebrow">404</p>
      <h1 id="not-found-title">Page not found</h1>
      <p>No workspace page exists at <code>{pathname}</code>.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "center", marginTop: "12px" }}>
        <Link className="button primary" to="/">Home</Link>
        <Link className="button secondary" to="/projects">Projects</Link>
        <Link className="button secondary" to="/docs">Docs</Link>
        <Link className="button secondary" to="/plans">Plans &amp; pricing</Link>
      </div>
    </section>
  );
}
