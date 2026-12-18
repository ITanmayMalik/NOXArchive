// Bridges the existing, framework-free workspace logic (dist/store.js, cloud sync, plans) into React.
import { useSyncExternalStore } from "react";
import { load, save } from "../../../dist/store.js";
import { workspaceStorageKey } from "../../../dist/features/cloud/account-session.js";
import { demoFromUrl } from "../../../dist/features/demo-mode.js";
demoFromUrl();
let state = load();
const listeners = new Set(), savers = new Set();
const emit = () => listeners.forEach((l) => l());
export const getWorkspace = () => state;
export const subscribe = (l) => (listeners.add(l), () => listeners.delete(l));
/** Runs after every local save, so account sync can upload the change. */
export const onSaved = (l) => (savers.add(l), () => savers.delete(l));
const commit = () => { const ok = save(state); if (ok) savers.forEach((l) => l()); return ok; };
/** Applies `fn(draft)` to a structural copy of the workspace, persists it and notifies React. */
export function update(fn) { const next = structuredClone(state); fn(next); state = next; commit(); emit(); return state; }
export const useWorkspace = (select = (s) => s) => useSyncExternalStore(subscribe, () => select(state));

/** Saves the current workspace as-is (used by the legacy shortcut helpers). */
export const persist = () => commit();

/** Saves and re-renders after legacy helpers changed the workspace object in place. */
export const touch = () => { const ok = commit(); emit(); return ok; };
/** Re-renders after cloud chat changed the workspace in place (it already cached it, so nothing is saved or uploaded). */
export const repaint = () => {
  state = { ...state, projects: [...state.projects], directs: [...state.directs], ...(state.groupChats ? { groupChats: [...state.groupChats] } : {}) };
  emit();
};
/** Reloads workspace state from localStorage (e.g. when another browser tab saved). */
export function syncFromStorage() { state = load(); emit(); }
/** Replaces the whole workspace (used by sign-in sync). */
export function replaceWorkspace(next, { persist: shouldPersist = true } = {}) { state = next; if (shouldPersist) save(state); emit(); }
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === workspaceStorageKey() && event.storageArea === localStorage) syncFromStorage();
  });
}
