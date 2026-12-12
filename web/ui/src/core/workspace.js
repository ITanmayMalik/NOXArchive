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
