// Bridges the existing, framework-free workspace logic (dist/store.js, cloud sync, plans) into React.
import { useSyncExternalStore } from "react";
import { load, save } from "../../../dist/store.js";
import { demoFromUrl } from "../../../dist/features/demo-mode.js";
demoFromUrl();
let state = load();
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
export const getWorkspace = () => state;
export const subscribe = (l) => (listeners.add(l), () => listeners.delete(l));
/** Applies `fn(draft)` to a structural copy of the workspace, persists it and notifies React. */
export function update(fn) { const next = structuredClone(state); fn(next); state = next; save(state); emit(); return state; }
export const useWorkspace = (select = (s) => s) => useSyncExternalStore(subscribe, () => select(state));

/** Saves the current workspace as-is (used by the legacy shortcut helpers). */
export const persist = () => save(state);

/** Saves and re-renders after legacy helpers changed the workspace object in place. */
export const touch = () => { save(state); emit(); };
/** Replaces the whole workspace (used by sign-in sync). */
export function replaceWorkspace(next) { state = next; save(state); emit(); }
