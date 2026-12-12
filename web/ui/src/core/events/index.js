import { useNotifications } from "../notifications.js";
import { startGithubWatcher } from "./github.js";
import { startMessageWatcher } from "./messages.js";
/** Starts the GitHub and chat watchers; each event becomes a notification. Call once from the shell, call the result on unmount. @param {object} options {getWorkspace, subscribe, notify?} @returns {Function} Stop. */
let active = null;
export function startEventWatchers({ getWorkspace, subscribe, notify = (event) => useNotifications.getState().push(event) }) {
  if (active) return () => {}; // already running (the shell may start it more than once)
  const stops = [startMessageWatcher({ getWorkspace, subscribe, notify }), startGithubWatcher({ getWorkspace, subscribe, notify })];
  const stop = () => { stops.forEach((s) => s()); if (active === stop) active = null; };
  return (active = stop);
}
export { diffRepository } from "../../../../dist/features/notification-data.js";
