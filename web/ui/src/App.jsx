import { Suspense } from "react";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { routes } from "./routes.jsx";
import Sidebar from "./components/shell/Sidebar.jsx";
import Toasts from "./components/shell/Toasts.jsx";
function Shell() {
  return (
    <div className="grid h-full grid-cols-[15rem_1fr] max-md:grid-cols-1">
      <Sidebar /><Toasts />
      <main className="overflow-auto"><Suspense fallback={<div className="p-6 text-muted">Loading…</div>}>
        <Routes>{routes.map(({ path, el: El }) => <Route key={path} path={path} element={<El />} />)}<Route path="*" element={<Navigate to="/home" replace />} /></Routes>
      </Suspense></main>
    </div>
  );
}
export default function App() { return <HashRouter><Shell /></HashRouter>; }
