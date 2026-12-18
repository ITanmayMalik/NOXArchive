import { go } from "./core/addresses.js";
import { startSelectionMotion } from "./core/selectionMotion.js";
import { Suspense, useEffect, useLayoutEffect } from "react";
import { createWorkspaceShortcuts } from "../../dist/features/workspace-shortcuts.js";
import { mountAppDownload } from "../../dist/features/app-download.js";
import { getWorkspace, subscribe, persist } from "./core/workspace.js";
import { BrowserRouter, Routes, Route, Navigate, useParams, useLocation } from "react-router-dom";
import { routes } from "./routes.jsx";
import { useTaskNotices } from "./core/taskNotices.js";
import { useTheme } from "./core/theme.js";
import LegacyShell from "./components/shell/LegacyShell.jsx";
import { destinations } from "./components/shell/ShellParts.jsx";
import Welcome from "./components/welcome/Welcome.jsx";
import Upsell from "./components/welcome/Upsell.jsx";
import Toasts from "./components/shell/Toasts.jsx";
import ShellActions from "./components/shell/ShellActions.jsx";
import PageBoundary from "./components/shell/PageBoundary.jsx";
import NotFound from "./pages/NotFound.jsx";
/** Old /note/:id links open the document editor inside Docs. */
function NoteRedirect() { const { id } = useParams(); return <Navigate to={`/docs?note=${encodeURIComponent(id)}`} replace />; }
function Shell() {
  const { pathname, search } = useLocation();
  useEffect(() => startSelectionMotion(), []);
  useTaskNotices();
  const { theme, toggle } = useTheme();
  const page = pathname.split("/")[1] || "home";
  const active = page === "note" ? "docs" : page === "project" ? "projects" : page;
  // A new page opens at its top. Jump links and filters on the same page keep their place.
  const query = new URLSearchParams(search), opened = ["note", "sheet", "folder"].map((k) => query.get(k) || "").join("|");
  useLayoutEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, [pathname, opened]);
  // Legacy CSS keys off body[data-view]; keep the same values the old app set.
  useEffect(() => { document.body.dataset.view = page; }, [page]);
  // The Starred/Recent block and Get app link are framework-free modules; mount them into their slots.
  useEffect(() => {
    const nav = (kind, id) => { go(kind === "project" ? `/project/${id}` : `/docs?note=${id}`); };
    const shortcuts = createWorkspaceShortcuts({ getState: getWorkspace, save: persist, onNavigate: nav, onChange: () => shortcuts.renderSidebar() });
    shortcuts.renderSidebar(); mountAppDownload();
    return subscribe(() => shortcuts.renderSidebar());
  }, []);
  const knownPage = ["home", "note"].includes(page) || routes.some((r) => r.path.split("/")[0].replace(/\*$/, "") === page) || destinations.some((d) => d[0] === active);
  const crumb = { href: page === "project" ? "/projects" : "/", parent: page === "project" ? "Projects" : "Workspace", name: page === "plans" ? pathname.includes("/compare") ? "Compare plans" : "Plans" : page === "help" ? "Help & feedback" : knownPage ? (destinations.find((d) => d[0] === active)?.[1] || "Projects") : "Not found" };
  return (
    <LegacyShell crumb={crumb} theme={theme} toggleTheme={toggle} active={active}>
      <Upsell key={page} page={page} />
      <PageBoundary at={pathname}>
      <Suspense fallback={<p className="page-loading" role="status">Loading…</p>}>
        <Routes>{routes.map(({ path, el: El }) => <Route key={path} path={path} element={<El />} />)}<Route path="home" element={<Navigate to="/" replace />} /><Route path="note/:id" element={<NoteRedirect />} /><Route path="*" element={<NotFound />} /></Routes>
      </Suspense>
      </PageBoundary>
      <Toasts /><ShellActions /><Welcome />
    </LegacyShell>
  );
}
export default function App() { return <BrowserRouter><Shell /></BrowserRouter>; }
