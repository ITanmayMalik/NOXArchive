import { NavLink } from "react-router-dom";
import { useTheme } from "../../core/theme.js";
import NotificationCenter from "./NotificationCenter.jsx";
const nav = [["home", "Home"], ["projects", "Projects"], ["docs", "Docs"], ["insights", "Insights"], ["chats", "Chats"], ["calendar", "Calendar"], ["plans", "Plans"]];
/** Fixed-height sidebar: it never scrolls, the account button is the one strong accent element, Get app stays as-is. */
export default function Sidebar() {
  const toggle = useTheme((s) => s.toggle), theme = useTheme((s) => s.theme);
  return (
    <nav aria-label="Primary" className="flex h-dvh flex-col gap-1 overflow-hidden border-r border-line bg-surface p-3 max-md:hidden">
      <div className="flex items-center justify-between pb-2"><span className="px-3 text-lg font-bold tracking-tight">NOX</span><NotificationCenter /></div>
      {nav.map(([to, text]) => <NavLink key={to} to={"/" + to} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent ${isActive ? "bg-accent-soft font-medium text-accent" : "hover:bg-wash"}`}>{text}</NavLink>)}
      <div className="mt-auto flex flex-col gap-2">
        <button className="rounded-lg border border-line px-3 py-2 text-left text-sm hover:bg-wash" onClick={(e) => toggle({ x: e.clientX, y: e.clientY })}>{theme === "dark" ? "Light mode" : "Dark mode"}</button>
        <button className="rounded-lg border border-line px-3 py-2 text-left text-sm hover:bg-wash">Get app</button>
        <NavLink to="/account" className="rounded-xl bg-accent px-3 py-3 text-sm font-semibold text-on-accent shadow-md transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Account &amp; settings</NavLink>
      </div>
    </nav>);
}
