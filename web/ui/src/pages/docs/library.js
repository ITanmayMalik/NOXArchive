import { documentScope } from "../../../../dist/features/personal-documents.js";
export const TITLE_MAX = 120;
/** Library row title: explicit title, else first body line (legacy behaviour), else author. */
export function libraryTitle(note) {
  return String(note.title || String(note.body || "").split("\n").find((l) => l.trim()) || note.author || "Empty document").slice(0, TITLE_MAX);
}
/** Editor heading: explicit title, else author (legacy). */
export const editorTitle = (note) => note.title || note.author || "Your document";
/** Folder names are one level of a path, so they never hold a slash. */
export const cleanFolderName = (name) => String(name || "").replace(/[\\/]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
/** True when `path` is `folder` or sits inside it. */
export const inFolder = (path, folder) => path === folder || String(path || "").startsWith(`${folder}/`);

/** Every folder as {project, path, name, count}: the ones documents sit in, plus empty ones made here. "" is Personal. */
export function listFolders(state) {
  const found = new Map();
  const add = (project, path, docs) => {
    const parts = String(path || "").split("/").filter(Boolean);
    parts.forEach((name, i) => {
      const full = parts.slice(0, i + 1).join("/"), key = JSON.stringify([project, full]);
      const folder = found.get(key) || { key, project, path: full, name, count: 0 };
      folder.count += docs;
      found.set(key, folder);
    });
  };
  for (const n of state.notes || []) add(n.project || "", n.folder, 1);
  for (const path of state.docFolders || []) add("", path, 0);
  for (const p of state.projects || []) for (const path of p.docFolders || []) add(p.id, path, 0);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const folderHome = (draft, project) => (project ? draft.projects.find((p) => p.id === project) : draft);
/** Keeps a folder even while it is empty. */
export function addFolder(draft, project, path) {
  const home = folderHome(draft, project);
  if (home && path && !(home.docFolders || []).includes(path)) home.docFolders = [...(home.docFolders || []), path];
}
/** Renames a folder, or removes it (`to` = its parent) without deleting anything inside. */
export function moveFolder(draft, project, from, to) {
  const next = (path) => (path === from ? to : to ? to + path.slice(from.length) : path.slice(from.length + 1));
  for (const n of draft.notes || []) if ((n.project || "") === project && inFolder(n.folder, from)) n.folder = next(n.folder);
  const home = folderHome(draft, project);
  if (home?.docFolders) home.docFolders = [...new Set(home.docFolders.map((p) => (inFolder(p, from) ? next(p) : p)).filter(Boolean))];
}

/** A document is "shared with you" when it lives in a project you joined or someone else wrote it. */
export function isSharedWithYou(state, note) {
  const me = new Set(["You", state.profile?.displayName || "You"]);
  const project = note.project ? (state.projects || []).find((p) => p.id === note.project) : null;
  return Boolean(project && (project.cloudChatOnly || !me.has(note.author || "You")));
}

export const SORTS = [["opened", "Last opened"], ["edited", "Last modified"], ["name", "Name"], ["project", "Project"]];
const edited = (n) => Number(n.updatedAt || n.createdAt) || 0;
/** Orders documents by the chosen column; ties fall back to the newest edit. */
export function sortDocuments(docs, sort) {
  const by = {
    opened: (a, b) => b.visited - a.visited,
    edited: () => 0,
    name: (a, b) => libraryTitle(a).localeCompare(libraryTitle(b)),
    project: (a, b) => a.projectName.localeCompare(b.projectName),
  }[sort] || (() => 0);
  return [...docs].sort((a, b) => by(a, b) || edited(b) - edited(a));
}

/** "just now", "5 min ago", "3 days ago", then the date. */
export function timeAgo(at, now = Date.now()) {
  if (!at) return "";
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)} d ago`;
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** Documents ordered by recent visit then last edit, filtered by search. */
export function listDocuments(state, query = "") {
  const visits = new Map((state.recent || []).filter((r) => r.kind === "note").map((r) => [r.id, Number(r.openedAt) || 0]));
  const q = String(query).toLocaleLowerCase();
  return (state.notes || []).map((n) => ({ ...n, visited: visits.get(n.id) || 0, projectName: documentScope(state, n) }))
    .filter((n) => `${n.title || ""} ${n.author} ${n.body} ${n.projectName}`.toLocaleLowerCase().includes(q)).sort((a, b) => b.visited - a.visited);
}
