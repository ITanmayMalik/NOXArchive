// Client adapter for the GitHub connection. No tokens or secrets ever reach the browser: the server holds them behind
// an httpOnly session cookie. demoAdapter is used in demo mode or when the server routes are not deployed (404/501).
import { cleanRepo, isLogin, isProjectId, isRepoName, SAMPLE_LOGIN, SAMPLE_REPO } from "./github-model.js";
import { githubUrl } from "../../../../dist/features/github/github-data.js";

export class UnavailableError extends Error { constructor(m = "GitHub connection is not available on this deployment.") { super(m); this.name = "UnavailableError"; } }
export class AuthError extends Error { constructor(m = "Sign in to connect GitHub.") { super(m); this.name = "AuthError"; } }
export class ShapeError extends Error { constructor(m = "GitHub returned an unexpected response.") { super(m); this.name = "ShapeError"; } }

const MAX_REPOS = 500;

/** Parses {login, repos:[{fullName,visibility}]}; throws ShapeError when anything is off. */
export function parseSession(body) {
  if (!body || typeof body !== "object" || !isLogin(body.login) || !Array.isArray(body.repos) || body.repos.length > MAX_REPOS) throw new ShapeError();
  const repos = body.repos.map(cleanRepo);
  if (repos.some((r) => !r)) throw new ShapeError();
  return { connected: true, login: body.login, repos };
}
/** Parses a link record {fullName,visibility,linkedBy,linkedAt}. */
export function parseLink(body) {
  const r = cleanRepo(body);
  if (!r || !isLogin(body.linkedBy) || !Number.isFinite(body.linkedAt)) throw new ShapeError();
  return { ...r, linkedBy: body.linkedBy, linkedAt: body.linkedAt };
}
/** Parses project data {repo:{owner,name,...}, branches, commits, pulls, issues}. */
export function parseProjectData(body) {
  if (!body || typeof body !== "object" || !body.repo || !isRepoName(`${body.repo.owner}/${body.repo.name}`)) throw new ShapeError();
  for (const k of ["branches", "commits", "pulls", "issues"]) if (!Array.isArray(body[k])) throw new ShapeError();
  return body;
}

/** Same-origin, cookie-credentialed JSON request. The custom header forces a CORS preflight, so cross-site forms cannot forge it. */
async function call(path, { method = "GET", body, fetchImpl = fetch } = {}) {
  let res;
  try {
    res = await fetchImpl(path, { method, credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json", "X-Requested-With": "nox-archive", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new UnavailableError(); }
  if (res.status === 404 || res.status === 501) throw new UnavailableError();
  if (res.status === 401 || res.status === 403) throw new AuthError();
  if (res.status === 204) return null;
  if (!res.ok) throw new Error("GitHub could not be reached. Try again in a moment.");
  try { return await res.json(); } catch { throw new ShapeError(); }
}

/** Real flow against /api/github/* (see GITHUB_INTEGRATION_PLAN.md section 3). */
export function createServerAdapter(fetchImpl = fetch) {
  const req = (path, o) => call(path, { ...o, fetchImpl });
  return {
    kind: "server", label: "GitHub",
    /** GET /api/github/repos: 204 = not connected yet. */
    async session() { const b = await req("/api/github/repos"); return b === null ? { connected: false, login: "", repos: [] } : parseSession(b); },
    /** POST /api/github/connect {projectId} -> {url}; the browser is sent to GitHub's install page (user picks repositories there). */
    async connect(projectId) {
      if (!isProjectId(projectId)) throw new ShapeError();
      const b = await req("/api/github/connect", { method: "POST", body: { projectId } });
      const url = githubUrl(b?.url);
      if (!url) throw new ShapeError();
      return { redirect: url };
    },
    async repos() { return (await this.session()).repos; },
    /** POST /api/github/link {projectId, fullName} -> link record. */
    async link(projectId, fullName) {
      if (!isProjectId(projectId) || !isRepoName(fullName)) throw new ShapeError();
      return parseLink(await req("/api/github/link", { method: "POST", body: { projectId, fullName } }));
    },
    /** POST /api/github/disconnect {projectId}. */
    async unlink(projectId) { if (!isProjectId(projectId)) throw new ShapeError(); await req("/api/github/disconnect", { method: "POST", body: { projectId } }); },
    /** GET /api/github/project/:id. */
    async projectData(projectId) { if (!isProjectId(projectId)) throw new ShapeError(); const b = await req(`/api/github/project/${encodeURIComponent(projectId)}`); return b === null ? null : parseProjectData(b); },
  };
}

/** Sample connection: no network. Links nox-demo/website-relaunch so the whole UI can be tested end to end. */
export function createDemoAdapter() {
  let connected = false;
  return {
    kind: "demo", label: "Sample connection",
    async session() { return connected ? { connected, login: SAMPLE_LOGIN, repos: [{ ...SAMPLE_REPO }] } : { connected: false, login: "", repos: [] }; },
    async connect() { connected = true; return { login: SAMPLE_LOGIN }; },
    async repos() { return [{ ...SAMPLE_REPO }]; },
    async link(projectId, fullName) { if (!isProjectId(projectId) || fullName !== SAMPLE_REPO.fullName) throw new ShapeError(); return { ...SAMPLE_REPO, linkedBy: SAMPLE_LOGIN, linkedAt: Date.now(), sample: true }; },
    async unlink() {},
    async projectData() { return null; },
  };
}

export const serverAdapter = createServerAdapter();
export const demoAdapter = createDemoAdapter();

/** Chooses the adapter: demo mode or a missing server (404/501/network) -> demoAdapter; otherwise the server. @returns {Promise<{adapter:object,session:object,signin?:boolean}>} Adapter plus its current session. */
export async function selectAdapter({ demo, server = serverAdapter, sample = demoAdapter } = {}) {
  if (demo) return { adapter: sample, session: await sample.session() };
  try { return { adapter: server, session: await server.session() }; }
  catch (e) {
    if (e instanceof UnavailableError) return { adapter: sample, session: await sample.session() };
    if (e instanceof AuthError) return { adapter: server, session: { connected: false, login: "", repos: [] }, signin: true };
    throw e;
  }
}
