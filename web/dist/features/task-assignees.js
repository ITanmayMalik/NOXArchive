import {esc,initials,projectAssignees,normalizeAssignee} from "../store.js";
import {recordReversal} from "./record-reversal.js";
import {isClosedSprintTask} from "./project-management.js";

/** Renders only current project members, beginning with Unassigned. @param {object} task Task record. @param {object} state Workspace. @returns {string} Accessible inline assignee selector. */
export function taskAssigneeControl(task,state){
  const selected=normalizeAssignee(state,task.project,task.assignee);
  const none=!selected||selected==="Unassigned",face=none?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="9" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/></svg>':esc(initials(selected));
  return `<span class="assignee-picker${none?" is-empty":""}" title="${esc(none?"Unassigned":selected)}"><span class="assignee-face avatar ${selected==="You"?"mine":"blue"}" aria-hidden="true">${face}</span><svg class="assignee-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><select class="task-assignee-select" data-task-assignee="${esc(task.id)}" ${isClosedSprintTask(state,task)?"disabled":""} aria-label="Assignee for ${esc(task.key||task.title)}: ${esc(none?"Unassigned":selected)}">${projectAssignees(state,task.project).map(name=>`<option value="${esc(name)}" ${name===selected?"selected":""}>${esc(name)}</option>`).join("")}</select></span>`;
}

/** Changes an assignment only when the person belongs to that task's project. @param {object} state Mutable workspace. @param {string} taskId Task identity. @param {string} name Project member or Unassigned. @returns {boolean} Whether an assignment changed. */
export function assignTask(state,taskId,name){
  const task=state.tasks.find(item=>item.id===taskId);
  if(!task||isClosedSprintTask(state,task)||!projectAssignees(state,task.project).includes(name)||task.assignee===name)return false;
  task.assignee=name;return true;
}

/** Saves optimistic inline assignments with rollback and targeted Undo. @param {object} options State, persistence, rendering and notice callbacks. @returns {Function} Removes the handler. */
export function bindTaskAssignees({getState,save,render,onNotice}){
  /** Applies a project-scoped assignment from a visible task row. @param {Event} event Assignee change. */
  function change(event){
    const field=event.target;if(!field.matches?.("[data-task-assignee]"))return;
    const state=getState(),task=state.tasks.find(item=>item.id===field.dataset.taskAssignee);if(!task)return;
    const before=structuredClone(task),target=field.value;
    if(!assignTask(state,task.id,target)){field.value=normalizeAssignee(state,task.project,task.assignee);return;}
    task.lastMutationId=crypto.randomUUID();const restore=recordReversal({tasks:[before]},{tasks:[structuredClone(task)]});
    render();if(!save()){restore(state);render();return;}
    document.querySelector(`[data-task-assignee="${CSS.escape(task.id)}"]`)?.focus({preventScroll:true});
    onNotice(`${task.key||"Task"}: ${target==="Unassigned"?"assignment cleared":`assigned to ${target}`}.`,()=>restore(getState()),{label:"Undo assignment",done:`${task.key||"Task"}: assignment restored.`});
  }
  document.addEventListener("change",change);return ()=>document.removeEventListener("change",change);
}
