import { Suspense, useEffect } from "react";
import { createWorkspaceShortcuts } from "../../dist/features/workspace-shortcuts.js";
import { mountAppDownload } from "../../dist/features/app-download.js";
import { getWorkspace, subscribe, persist } from "./core/workspace.js";
import { HashRouter, Routes, Route, Navigate, useParams, useLocation } from "react-router-dom";
import { routes } from "./routes.jsx";
import { useTheme } from "./core/theme.js";
import LegacyShell from "./components/shell/LegacyShell.jsx";
import { destinations } from "./components/shell/ShellParts.jsx";
import Welcome from "./components/welcome/Welcome.jsx";
import Upsell from "./components/welcome/Upsell.jsx";
import Toasts from "./components/shell/Toasts.jsx";
import ShellActions from "./components/shell/ShellActions.jsx";
/** Old /note/:id links open the document editor inside Docs. */
function NoteRedirect() { const { id } = useParams(); return <Navigate to={`/docs?note=${encodeURIComponent(id)}`} replace />; }
function Shell() {
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  const page = pathname.split("/")[1] || "home";
  const active = page === "note" ? "docs" : page === "project" ? "projects" : page;
  // Legacy CSS keys off body[data-view]; keep the same values the old app set.
  useEffect(() => { document.body.dataset.view = page; }, [page]);
  // The Starred/Recent block and Get app link are framework-free modules; mount them into their slots.
  useEffect(() => {
    const nav = (kind, id) => { location.hash = kind === "project" ? `#/project/${id}` : `#/docs?note=${id}`; };
    const shortcuts = createWorkspaceShortcuts({ getState: getWorkspace, save: persist, onNavigate: nav, onChange: () => shortcuts.renderSidebar() });
    shortcuts.renderSidebar(); mountAppDownload();
    return subscribe(() => shortcuts.renderSidebar());
  }, []);
  const crumb = { href: page === "project" ? "#/projects" : "#/home", parent: page === "project" ? "Projects" : "Workspace", name: destinations.find((d) => d[0] === active)?.[1] || "Projects" };
  return (
    <LegacyShell crumb={crumb} theme={theme} toggleTheme={toggle} active={active}>
      <Upsell key={page} page={page} />
      <Suspense fallback={null}>
        <Routes>{routes.map(({ path, el: El }) => <Route key={path} path={path} element={<El />} />)}<Route path="note/:id" element={<NoteRedirect />} /><Route path="*" element={<Navigate to="/home" replace />} /></Routes>
      </Suspense>
      <Toasts /><ShellActions /><Welcome />
    </LegacyShell>
  );
}
// Old links look like #home or #project/ID; rewrite them once to the router's #/home form.
if (location.hash && !location.hash.startsWith("#/")) history.replaceState(null, "", "#/" + location.hash.slice(1));
// Links written in the old #page form (shortcuts, legacy helpers) keep working.
addEventListener("hashchange", () => { if (location.hash && !location.hash.startsWith("#/")) history.replaceState(null, "", "#/" + location.hash.slice(1)), dispatchEvent(new PopStateEvent("popstate")); });
export default function App() { return <HashRouter><Shell /></HashRouter>; }
