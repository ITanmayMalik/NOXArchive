import { fresh } from "./core/fresh-chunk.js";
import { lazy } from "react";
import Home from "./pages/Home.jsx"; // the landing page is in the first chunk, so it paints without a second request
// One lazy chunk per page: each loads only when visited. Agents replace the files in src/pages/.
export const routes = [
  { path: "/", el: Home },
  { path: "projects", el: lazy(fresh(() => import("./pages/Projects.jsx"))) },
  { path: "docs", el: lazy(fresh(() => import("./pages/Docs.jsx"))) },
  { path: "insights", el: lazy(fresh(() => import("./pages/Insights.jsx"))) },
  { path: "chats/*", el: lazy(fresh(() => import("./pages/Chats.jsx"))) },
  { path: "project/:id/*", el: lazy(fresh(() => import("./pages/Project.jsx"))) },
  { path: "plans", el: lazy(fresh(() => import("./pages/Plans.jsx"))) },
  { path: "plans/compare", el: lazy(fresh(() => import("./pages/PlanComparison.jsx"))) },
  { path: "login", el: lazy(fresh(() => import("./pages/Auth.jsx"))) },
  { path: "signup", el: lazy(fresh(() => import("./pages/Auth.jsx"))) },
  { path: "calendar", el: lazy(fresh(() => import("./pages/Calendar.jsx"))) },
  { path: "help", el: lazy(fresh(() => import("./pages/Help.jsx"))) },
];

/** Fetches the main pages while the browser is idle, so moving between them does not wait on the network. */
export function preloadPages(win = window) {
  if (win.navigator.connection?.saveData) return;
  const idle = win.requestIdleCallback ?? ((fn) => win.setTimeout(fn, 1));
  win.setTimeout(() => idle(() => {
    for (const load of [() => import("./pages/Docs.jsx"), () => import("./pages/Projects.jsx"), () => import("./pages/Project.jsx"), () => import("./pages/Chats.jsx"), () => import("./pages/Insights.jsx"), () => import("./pages/Plans.jsx")]) load().catch(() => {});
  }), 1500);
}
