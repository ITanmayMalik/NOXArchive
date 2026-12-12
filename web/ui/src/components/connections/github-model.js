// Pure rules for linking a GitHub repository to a NOX Archive project (one repository per project, owner only).
import { canManageLocalProject } from "../../../../dist/features/cloud/project-ownership.js";
import { githubUrl } from "../../../../dist/features/github/github-data.js";

export const REPO_RE = /^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/;
export const PROJECT_ID_RE = /^[A-Za-z0-9._-]{1,80}$/;
export const SAMPLE_REPO = Object.freeze({ fullName: "nox-demo/website-relaunch", visibility: "public" });
export const SAMPLE_LOGIN = "nox-demo";
const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** Strict repository name check (owner/name; no dot-only segments). @param {unknown} v Candidate. @returns {boolean} Valid. */
export const isRepoName = (v) => typeof v === "string" && REPO_RE.test(v) && !v.split("/").some((p) => p === "." || p === "..");
export const isProjectId = (v) => typeof v === "string" && PROJECT_ID_RE.test(v);
export const isLogin = (v) => typeof v === "string" && LOGIN_RE.test(v);

/** Validates one repository record from any source. @param {unknown} raw Candidate. @returns {{fullName:string,visibility:string}|null} Clean record or null. */
export function cleanRepo(raw) {
  if (!raw || typeof raw !== "object" || !isRepoName(raw.fullName)) return null;
  return { fullName: raw.fullName, visibility: raw.visibility === "private" ? "private" : "public" };
}

/** The repository stored on a project, or null if none or malformed. @param {object|undefined} project Project. @returns {object|null} Link record. */
export function projectRepo(project) {
  const r = project?.githubRepo, c = cleanRepo(r);
  return c ? { ...c, linkedBy: String(r.linkedBy || ""), linkedAt: Number(r.linkedAt) || 0, sample: r.sample === true } : null;
}

/** Projects the current user owns (the only ones a repository can be attached to). @param {object} ws Workspace. @returns {object[]} Projects. */
export const ownedProjects = (ws) => (ws?.projects || []).filter((p) => canManageLocalProject(p));

/** Whether this client may link/unlink a repository on the project. @param {object|undefined} project Project. @returns {boolean} Allowed. */
export const canConnectRepo = (project) => !!project && canManageLocalProject(project);

/** Attaches a repository to a project on a draft workspace. One repository per project: replacing needs `replace`. @param {object} ws Draft workspace (mutated). @param {string} projectId Project id. @param {object} repo Repository record. @param {{linkedBy:string,replace?:boolean,sample?:boolean,now?:number}} opts Options. @returns {{ok:boolean,error?:string}} Result. */
export function linkRepo(ws, projectId, repo, { linkedBy, replace = false, sample = false, now = Date.now() } = {}) {
  const project = ws?.projects?.find((p) => p.id === projectId), clean = cleanRepo(repo);
  if (!project) return { ok: false, error: "Choose a project first." };
  if (!canConnectRepo(project)) return { ok: false, error: "Only the project owner can connect a repository." };
  if (!clean) return { ok: false, error: "That repository name is not valid." };
  if (projectRepo(project) && !replace) return { ok: false, error: "This project already has a repository. Change or disconnect it first." };
  project.githubRepo = { ...clean, linkedBy: isLogin(linkedBy) ? linkedBy : "", linkedAt: now, ...(sample ? { sample: true } : {}) };
  return { ok: true };
}

/** Detaches the project's repository (owner only). @param {object} ws Draft workspace. @param {string} projectId Project id. @returns {{ok:boolean,error?:string}} Result. */
export function unlinkRepo(ws, projectId) {
  const project = ws?.projects?.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: "Choose a project first." };
  if (!canConnectRepo(project)) return { ok: false, error: "Only the project owner can disconnect a repository." };
  project.githubRepo = null;
  return { ok: true };
}

/** Summarises the connection for the settings row. @param {object} ws Workspace. @returns {{connected:boolean,login:string,repos:string[],sample:boolean}} Status. */
export function githubStatus(ws) {
  const links = (ws?.projects || []).map(projectRepo).filter(Boolean);
  return { connected: links.length > 0, login: links.find((l) => l.linkedBy)?.linkedBy || "", repos: links.map((l) => l.fullName), sample: links.length > 0 && links.every((l) => l.sample) };
}

/** Safe outward repository link. @param {string} fullName Repository. @returns {string} https://github.com URL or "". */
export const repoUrl = (fullName) => (isRepoName(fullName) ? githubUrl(`https://github.com/${fullName}`) : "");
