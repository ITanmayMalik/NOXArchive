import { sameData, mergeWorkspace } from "./workspace-merge.js";

/** Serializes account sync, retries offline changes, and never acknowledges an unpersisted checkpoint. @param {object} options Remote, capture, apply and status callbacks. @returns {object} Queue and cleanup controls. */
export function createWorkspaceSync({
  remote,
  capture,
  apply,
  onStatus = () => {},
  delay = 100,
}) {
  let stopped = false,
    running = false,
    queued = false,
    timer = null,
    retry = 0,
    unsubscribe = null,
    lastRevision = null;
  /** Coalesces edits into one network reconciliation. @param {boolean} immediate Whether to run now. */
  function schedule(immediate = false) {
    if (stopped) return;
    queued = true;
    clearTimeout(timer);
    if (!running) timer = setTimeout(run, immediate ? 0 : delay);
  }
  /** Reconciles a saved local frame and retries if either device writes during awaits. @returns {Promise<void>} Completion. */
  async function run() {
    if (stopped || running) return;
    running = true;
    queued = false;
    onStatus("syncing");
    try {
      let complete = false;
      for (let attempt = 0; attempt < 8 && !stopped; attempt++) {
        const frame = capture(),
          server = await remote.read(frame.baseline);
        if (stopped) return;
        const merge = server
          ? mergeWorkspace(
              frame.baseline?.document,
              frame.document,
              server.document,
            )
          : { document: frame.document, conflicts: 0 };
        const accepted =
          server && sameData(merge.document, server.document)
            ? server
            : await remote.publish(server, merge.document, merge.conflicts);
        if (stopped) return;
        if (!accepted) continue;
        if (!sameData(capture().document, frame.document)) continue;
        if ((await apply(frame.document, accepted)) === false)
          throw Error("The account update could not be saved on this browser.");
        if (stopped) return;
        lastRevision = accepted.revision;
        retry = 0;
        onStatus(merge.conflicts > 0 ? "synced-conflicts" : "synced");
        complete = true;
        break;
      }
      if (!complete && !stopped)
        throw Error("Another device is updating this workspace.");
    } catch {
      if (!stopped) {
        onStatus("pending");
        retry++;
        queued = true;
        timer = setTimeout(
          run,
          Math.min(60000, 1000 * 2 ** Math.min(retry - 1, 6)),
        );
      }
    } finally {
      running = false;
      if (queued && !stopped && !retry) schedule();
    }
  }
  /** Restarts after connectivity returns. */
  function online() {
    retry = 0;
    schedule(true);
  }
  /** Starts listening and performs the initial reconciliation. */
  function start() {
    unsubscribe = remote.listen(
      (revision) => {
        if (revision !== lastRevision) schedule(true);
      },
      () => {
        onStatus("pending");
        schedule();
      },
    );
    globalThis.addEventListener?.("online", online);
    schedule(true);
  }
  /** Invalidates every in-flight result and listener on account changes. */
  function stop() {
    stopped = true;
    clearTimeout(timer);
    unsubscribe?.();
    globalThis.removeEventListener?.("online", online);
  }
  /** Records a revision adopted from another same-browser tab without triggering an extra read. @param {string|undefined} revision Baseline revision. */
  function noteRevision(revision) {
    if (revision) lastRevision = revision;
  }
  return { start, schedule, stop, run, noteRevision };
}
