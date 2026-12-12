import { Suspense } from "react";
import { HashRouter, Routes, Route, Navigate, NavLink } from "react-router-dom";
import { routes } from "./routes.jsx";
import { useTheme } from "./core/theme.js";
const nav = [["home","Home"],["projects","Projects"],["docs","Docs"],["insights","Insights"],["chats","Chats"],["calendar","Calendar"],["plans","Plans"]];
function Shell() {
  const toggle = useTheme((s) => s.toggle);
  return (
    <div className="grid h-full grid-cols-[15rem_1fr] max-md:grid-cols-1">
      <nav aria-label="Primary" className="flex flex-col gap-1 overflow-hidden border-r border-line bg-surface p-3 max-md:hidden">
        {nav.map(([to, label]) => <NavLink key={to} to={"/" + to} className={({ isActive }) => `rounded-lg px-3 py-2 transition-colors ${isActive ? "bg-accent-soft text-accent" : "hover:bg-wash"}`}>{label}</NavLink>)}
        <button className="mt-auto rounded-lg px-3 py-2 text-left hover:bg-wash" onClick={(e) => toggle({ x: e.clientX, y: e.clientY })}>Toggle theme</button>
      </nav>
      <main className="overflow-auto"><Suspense fallback={<div className="p-6 text-muted">Loading…</div>}>
        <Routes>{routes.map(({ path, el: El }) => <Route key={path} path={path} element={<El />} />)}<Route path="*" element={<Navigate to="/home" replace />} /></Routes>
      </Suspense></main>
    </div>
  );
}
export default function App() { return <HashRouter><Shell /></HashRouter>; }
