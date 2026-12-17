/* After an update, an open tab still asks for the old page files, which the server no longer has.
   Reloading picks up the new ones. At most one reload a minute, so a file that is really missing cannot loop. */
const KEY = "nox.reloaded-for-update";

export function reloadOnce(win = window) {
  try {
    if (Date.now() - Number(win.sessionStorage.getItem(KEY) || 0) < 60000) return false;
    win.sessionStorage.setItem(KEY, String(Date.now()));
  } catch { return false; }
  win.location.reload();
  return true;
}

/** Wraps a lazy import: a file that has gone reloads the page; if that already happened, the error is shown. */
export const fresh = (load) => () => load().catch((error) => (reloadOnce() ? new Promise(() => {}) : Promise.reject(error)));
