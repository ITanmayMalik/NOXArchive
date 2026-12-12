import {esc} from "../store.js";
import {recordReversal} from "./record-reversal.js";
import {isClosedSprintTask} from "./project-management.js";

/** Renders the points cell: an inline number field for open work, plain text once a sprint is closed. @param {object} task Work item. @param {object} state Workspace. @param {boolean} readonly Whether editing is locked. @returns {string} Cell content. */
export function taskPointsControl(task,state,readonly){
  const label=`Story points for ${esc(task.key||task.title)}`;
  if(readonly||isClosedSprintTask(state,task))return `<span class="task-estimate" aria-label="${task.points} story points">${task.points}</span>`;
  return `<input class="task-points-input" type="number" inputmode="numeric" min="0" max="999" step="1" value="${Number(task.points)||0}" data-task-points="${esc(task.id)}" aria-label="${label}">`;
}

/** Saves an inline points edit with rollback and Undo; invalid entries revert to the stored value. @param {object} options State, persistence, rendering and notice callbacks. @returns {Function} Removes the handler. */
export function bindTaskPoints({getState,save,render,onNotice}){
  /** Applies a points change from a backlog or board row. @param {Event} event Field change. */
  function change(event){
    const field=event.target;if(!field.matches?.("[data-task-points]"))return;
    const state=getState(),task=state.tasks.find(item=>item.id===field.dataset.taskPoints);if(!task)return;
    const value=Number(field.value);
    if(!Number.isInteger(value)||value<0||value>999||isClosedSprintTask(state,task)||value===Number(task.points)){field.value=Number(task.points)||0;return;}
    const before=structuredClone(task);task.points=value;task.lastMutationId=crypto.randomUUID();
    const restore=recordReversal({tasks:[before]},{tasks:[structuredClone(task)]});
    render();if(!save()){restore(state);render();return;}
    document.querySelector(`[data-task-points="${CSS.escape(task.id)}"]`)?.focus({preventScroll:true});
    onNotice(`${task.key||"Task"}: ${value} story ${value===1?"point":"points"}.`,()=>restore(getState()),{label:"Undo points",done:`${task.key||"Task"}: points restored.`});
  }
  document.addEventListener("change",change);return ()=>document.removeEventListener("change",change);
}
