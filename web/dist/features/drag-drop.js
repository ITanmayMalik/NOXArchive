import { keyboardTaskMove } from "./task-movement.js";
const taskType = "application/x-bulletin-task-id";

/**
 * Wires native file drops, work-card movement and keyboard equivalents through delegated listeners.
 * @param {object} options Host callbacks; each reads the latest workspace rather than a stale render.
 * @param {Function} options.getState Returns current workspace.
 * @param {Function} options.onMove Commits one reversible work move.
 * @param {Function} options.onImport Receives selected files and the optional project under the pointer.
 * @param {Function} options.onSprintMove Commits a planning assignment without changing status.
 * @returns {Function} Removes all listeners when the host is torn down.
 */
export function bindDragAndDrop({ getState, onMove, onImport, onSprintMove = () => {} }) {
  let dragged = null, depth = 0, highlight = null, targetRow = null;
  const overlay = document.createElement("div");
  overlay.className = "file-drop-overlay";
  overlay.hidden = true;
  overlay.innerHTML = '<strong>Drop files to import</strong><span>Documents become notes · CSV files become tasks</span>';
  document.body.append(overlay);

  /** Detects system files while the native drag store is protected. @param {DragEvent} event Drag event. @returns {boolean} Whether files are being carried. */
  function files(event) { return [...(event.dataTransfer?.types || [])].includes("Files"); }
  /** Clears transient highlights without changing the workspace layout. */
  function clear() {
    highlight?.classList.remove("drop-target"); targetRow?.classList.remove("drop-before");
    document.querySelectorAll(".task-dragging").forEach(node => node.classList.remove("task-dragging"));
    highlight = targetRow = null; depth = 0; overlay.hidden = true; document.body.classList.remove("dragging-files");
  }
  /** Starts only a known local work-item drag. @param {DragEvent} event Drag start event. */
  function start(event) {
    const node = event.target.closest?.("[data-task-id]");
    if (!node || node.getAttribute("draggable")==="false" || !getState().tasks.some(task => task.id === node.dataset.taskId)) return;
    dragged = node.dataset.taskId;
    event.dataTransfer.setData(taskType, dragged); event.dataTransfer.effectAllowed = "move";
    node.classList.add("task-dragging");
  }
  /** Shows a non-intercepting overlay only for actual file imports. @param {DragEvent} event Drag enter event. */
  function enter(event) { if (files(event)) { depth++; overlay.hidden = false; document.body.classList.add("dragging-files"); } }
  /** Resolves live project, lane and insertion targets without rerendering during a drag. @param {DragEvent} event Drag-over event. */
  function over(event) {
    if (files(event)) {
      event.preventDefault(); event.dataTransfer.dropEffect = "copy";
      const project = event.target.closest?.("[data-import-project]");
      const record = getState().projects.find(item => item.id === project?.dataset.importProject);
      overlay.querySelector("strong").textContent = record ? `Import into ${record.name}` : "Drop files to import";
      overlay.hidden = false; return;
    }
    if (!dragged || !event.dataTransfer?.types.includes(taskType)) return;
    if(event.target.closest?.('[data-sprint-readonly]'))return;
    const row = event.target.closest?.("[data-task-id]");
    const planning=event.target.closest?.("[data-drop-sprint]");
    if(planning&&getState().tasks.find(task=>task.id===dragged)?.project!==planning.dataset.dropProject)return;
    const zone = planning || event.target.closest?.("[data-drop-status], [data-task-list]");
    if (!zone && !row) return;
    event.preventDefault(); event.dataTransfer.dropEffect = "move";
    highlight?.classList.remove("drop-target"); targetRow?.classList.remove("drop-before");
    highlight = zone; targetRow = row?.dataset.taskId !== dragged ? row : null;
    highlight?.classList.add("drop-target"); targetRow?.classList.add("drop-before");
  }
  /** Allows dropping files to choose a destination rather than navigating to the file. @param {DragEvent} event Drop event. */
  function drop(event) {
    if(event.target.closest?.("#import-entry")){clear();return;}
    if (files(event)) {
      event.preventDefault(); event.stopImmediatePropagation();
      const selected = [...event.dataTransfer.files];
      const project = event.target.closest?.("[data-import-project]")?.dataset.importProject;
      clear(); dragged = null; if (selected.length) onImport(selected, project); return;
    }
    if (!dragged || event.dataTransfer?.getData(taskType) !== dragged) return;
    if(event.target.closest?.('[data-sprint-readonly]')){event.preventDefault();dragged=null;clear();return;}
    const planning=event.target.closest?.("[data-drop-sprint]");
    if(planning){event.preventDefault();event.stopPropagation();const id=dragged,before=event.target.closest?.("[data-task-id]")?.dataset.taskId||null;dragged=null;clear();onSprintMove(id,planning.dataset.dropSprint,planning.dataset.dropProject,before);return;}
    const row = event.target.closest?.("[data-task-id]");
    const zone = event.target.closest?.("[data-drop-status], [data-task-list]");
    if (!row && !zone) return;
    event.preventDefault(); event.stopPropagation();
    const task = getState().tasks.find(item => item.id === dragged);
    const statusZone = event.target.closest?.("[data-drop-status]");
    const preserveActive = statusZone?.dataset.dropActive === "true" && ["In progress","In review"].includes(task?.status);
    const status = preserveActive ? task.status : statusZone?.dataset.dropStatus || task?.status;
    const beforeId = row?.dataset.taskId || null;
    const id = dragged; dragged = null; clear(); if (task) onMove(id, status, beforeId);
  }
  /** Clears file overlays when the drag leaves the window. @param {DragEvent} event Drag leave event. */
  function leave(event) { if (files(event) && --depth <= 0) clear(); }
  /** Ends a local drag even when its drop is canceled. */
  function end() { dragged = null; clear(); }
  /** Provides status and order movement without requiring a pointer. @param {KeyboardEvent} event Keyboard event. */
  function keyed(event) {
    const node = event.target.closest?.("[data-task-id]");
    if (!node || !event.altKey || !event.key.startsWith("Arrow") || event.target.matches("input,textarea,select")) return;
    const move = keyboardTaskMove(getState(), node.dataset.taskId, event.key);
    event.preventDefault(); if (move) onMove(node.dataset.taskId, move.status, move.beforeId);
  }
  const listeners = {dragstart:start, dragenter:enter, dragover:over, drop, dragleave:leave, dragend:end, keydown:keyed};
  for (const [type, listener] of Object.entries(listeners)) document.addEventListener(type, listener, type === "drop");
  return () => { for (const [type, listener] of Object.entries(listeners)) document.removeEventListener(type, listener, type === "drop"); overlay.remove(); };
}
