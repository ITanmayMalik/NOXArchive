// Tiny drag-and-drop helpers shared by the board, backlog and sprint lists (native HTML5 DnD, keyboard alternatives live in the views).
export const TASK_MIME = "application/x-bulletin-task-id";
let current = null;
export const draggedTask = () => current;
/** Props that make an element a draggable work item. @param {string} taskId Work item id. @param {boolean} enabled Whether dragging is allowed. */
export function dragProps(taskId, enabled = true) {
  if (!enabled) return { draggable: false };
  return {
    draggable: true,
    onDragStart: (event) => { current = taskId; event.dataTransfer.setData(TASK_MIME, taskId); event.dataTransfer.effectAllowed = "move"; event.currentTarget.style.opacity = ".5"; },
    onDragEnd: (event) => { current = null; event.currentTarget.style.opacity = ""; },
  };
}
/** The task a drop landed on, used as the insertion point. @param {import("react").DragEvent} event Drag event. @returns {string|null} Task id or null. */
export const dropBefore = (event) => { const id = event.target.closest?.("[data-task-id]")?.dataset.taskId; return id && id !== current ? id : null; };
