/** Page names the app owns. Old "#name/…" and "#/name/…" links are recognised by these. */
export const ROUTES = ["home", "projects", "docs", "insights", "chats", "project", "note", "plans", "login", "signup", "calendar", "work"];

/** The path an old hash link stands for, or null when the hash is not a page (an in-page anchor, a sign-in token). */
export function hashRoute(hash) {
  const rest = String(hash || "").replace(/^#\/?/, "");
  return hash?.startsWith("#") && ROUTES.includes(rest.split(/[/?]/)[0]) ? `/${rest}` : null;
}

/** The current page as "/name/…", whether the address is a path or a not-yet-rewritten hash link. */
export const routePath = (where = location) => hashRoute(where.hash) || `${where.pathname}${where.search || ""}`;
