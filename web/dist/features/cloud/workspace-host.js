import { load, save } from "../../store.js";
import {
  signedInAccount,
  setAccountSession,
  workspaceStorageKey,
} from "./account-session.js";
import { fromNative, toNative } from "./workspace-adapter.js";
import { sameData, mergeWorkspace } from "./workspace-merge.js";
import { assertPlanTransition } from "../plans.js";
import { workspaceUpdates } from "../workspace-updates.js";

/** Atomically caches a received cloud state without inventing new sprint observations. @param {object} state Received state. @returns {boolean} Save result. */
function saveReceived(state) {
  try {
    localStorage.setItem(workspaceStorageKey(), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
/** Keeps simultaneous browser-tab changes instead of overwriting the account cache. @param {object} before Prior local commit. @param {object} next Proposed commit. */
export function reconcileAccountStorage(before, next) {
  if (!signedInAccount()) return;
  let disk;
  try {
    disk = JSON.parse(localStorage.getItem(workspaceStorageKey()) || "null");
  } catch {
    throw Error("The account cache is unavailable. Reload before saving.");
  }
  if (!disk || sameData(before, disk)) return;
  const merged = mergeWorkspace(
    toNative(before),
    toNative(next),
    toNative(disk),
  );
  if (merged.conflicts)
    throw Error(
      "This item changed in another tab. Reload to review the latest version before saving.",
    );
  const result = fromNative(merged.document, next);
  for (const key of [
    "projects",
    "notes",
    "tasks",
    "sprints",
    "nativeDocument",
    "profile",
  ])
    next[key] = result[key];
  next._cloud = disk._cloud;
}
/** Supplies state transitions without giving the Firebase controller ownership of UI rendering. @param {object} host Host callbacks. @returns {object} Account connection callbacks. */
export function accountWorkspaceHost(host) {
  return {
    ...host,
    /** Persists the server-backed chat cache separately from network acknowledgement. */
    cacheChat() {
      saveReceived(host.getState());
    },
    /** Flushes the old owner before selecting a separately scoped cache. @param {object|null} account New verified identity. @returns {boolean} Transition saved. */
    switchOwner(account, { force = false } = {}) {
      if (host.flush(force) === false && !force) return false;
      host.lock();
      const previous = signedInAccount();
      setAccountSession(account);
      const state = load();
      if (account && !state.nativeDocument && !state.projects.length)
        state.profile = {
          displayName: account.username || "NOX Archive user",
          bio: "",
        };
      if (!saveReceived(state) && !force) {
        setAccountSession(previous);
        host.onNotice(
          "Could not open the account cache. Your previous workspace is kept.",
        );
        return false;
      }
      host.replaceState(state, true);
      return true;
    },
    /** Applies only the checkpoint whose local frame is still current. @param {object} expected Captured local document. @param {object} frame Server-committed snapshot. @returns {boolean} Locally persisted acknowledgement. */
    applyRemote(expected, frame) {
      if (
        document.querySelector("#modal[open] form") &&
        !document.querySelector("#modal .cloud-auth")
      )
        return false;
      if (
        host.flush() === false ||
        !sameData(toNative(host.getState()), expected)
      )
        return false;
      const next = fromNative(frame.document, host.getState());
      if (host.getState()._cloud?.baseline)
        next.activity = workspaceUpdates(host.getState(), next);
      next._cloud = { baseline: frame };
      if (!saveReceived(next)) return false;
      host.lockIfChanged?.(next);
      host.replaceState(next, false);
      return true;
    },
    /** Enforces the active Free/Premium limits before saving an explicit guest import. @param {object} next Combined state. @returns {boolean} Saved result. */
    importState(next) {
      try {
        assertPlanTransition(host.getState(), next);
      } catch (error) {
        host.onNotice(error.message);
        return false;
      }
      if (!save(next)) {
        host.onNotice(
          "The guest import could not be saved. Neither workspace was changed.",
        );
        return false;
      }
      host.replaceState(next, false);
      return true;
    },
    /** Replaces only a remotely changed profile thumbnail. @param {string|null} photo Canonical photo. */
    applyPhoto(photo) {
      const state = host.getState(),
        value = photo ? `data:image/jpeg;base64,${photo}` : null;
      if ((state.profilePhoto || null) === value) return;
      const next = { ...state, profilePhoto: value };
      if (saveReceived(next)) host.replaceState(next, false);
    },
    /** Keeps a failed note draft open instead of discarding it during explicit sign-out. @returns {Promise<void>} Safe transition. */
    async beforeSignOut() {
      if (host.flush() === false)
        throw Error("Save this document before signing out.");
    },
  };
}
