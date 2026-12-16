import { lazy } from "react";
// One lazy chunk per page: each loads only when visited. Agents replace the files in src/pages/.
export const routes = [
  { path: "/", el: lazy(() => import("./pages/Home.jsx")) },
  { path: "projects", el: lazy(() => import("./pages/Projects.jsx")) },
  { path: "docs", el: lazy(() => import("./pages/Docs.jsx")) },
  { path: "insights", el: lazy(() => import("./pages/Insights.jsx")) },
  { path: "chats/*", el: lazy(() => import("./pages/Chats.jsx")) },
  { path: "project/:id/*", el: lazy(() => import("./pages/Project.jsx")) },
  { path: "plans", el: lazy(() => import("./pages/Plans.jsx")) },
  { path: "plans/compare", el: lazy(() => import("./pages/PlanComparison.jsx")) },
  { path: "login", el: lazy(() => import("./pages/Auth.jsx")) },
  { path: "signup", el: lazy(() => import("./pages/Auth.jsx")) },
  { path: "calendar", el: lazy(() => import("./pages/Calendar.jsx")) },
];
