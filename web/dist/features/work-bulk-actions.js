import {esc,statuses,projectAssignees} from "../store.js";
import {visibleWorkTasks} from "./work-selection.js";
import {assignSprint,isClosedSprintTask} from "./project-management.js";
import {recordReversal} from "./record-reversal.js";
const actions={status:"Change status",assignee:"Assign people",sprint:"Move to sprint"};

/** Lists people who can be assigned every selected task. @param {object} state Workspace. @param {Array<object>} tasks Selected tasks. @returns {Array<string>} Shared eligible members. */
export function sharedAssignees(state,tasks){return tasks.length?projectAssignees(state,tasks[0].project).filter(name=>tasks.every(task=>projectAssignees(state,task.project).includes(name))):["Unassigned"];}

/** Renders context-aware bulk controls without exposing invalid cross-project destinations. @param {Array<object>} tasks Selected visible tasks. @param {object} state Workspace. @param {object} ui Transient action choice. @returns {string} Bulk action bar. */
export function bulkActions(tasks,state,ui){
  const action=Object.hasOwn(actions,ui.bulkAction)?ui.bulkAction:"status",oneProject=new Set(tasks.map(task=>task.project)).size===1;
  let field="";
  if(action==="status")field=`<label class="sr-only" for="bulk-status">New status</label><select id="bulk-status">${statuses.map(status=>`<option>${status}</option>`).join("")}</select>`;
  if(action==="assignee")field=`<label class="sr-only" for="bulk-value">Assign selected tasks to</label><select id="bulk-value">${sharedAssignees(state,tasks).map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join("")}</select>`;
  if(action==="sprint")field=`<label class="sr-only" for="bulk-value">Destination sprint</label><select id="bulk-value" ${oneProject?"":"disabled"}><option value="">Backlog</option>${(state.sprints||[]).filter(sprint=>sprint.project===tasks[0]?.project&&sprint.status!=="completed").map(sprint=>`<option value="${esc(sprint.id)}">${esc(sprint.title)}</option>`).join("")}</select>${oneProject?"":'<span class="bulk-action-hint">Select tasks from one project to move sprints.</span>'}`;
  return `<div class="work-bulk-actions"><span class="work-bulk-count">${tasks.length} selected</span><div class="bulk-action-options" role="group" aria-label="Bulk action">${Object.entries(actions).map(([value,label])=>`<button type="button" class="bulk-action-option" data-bulk-kind="${value}" aria-pressed="${action===value}">${label}</button>`).join("")}</div>${field}<button class="button primary" ${action==="status"?'data-action="apply-bulk-status"':'data-bulk-apply="true"'} ${action==="sprint"&&!oneProject?"disabled":""}>${{status:"Apply status",assignee:"Assign",points:"Apply points",sprint:"Move tasks"}[action]}</button><button class="button secondary" data-action="clear-task-selection">Clear selection</button></div>`;
}

/** Validates the entire batch before changing any task and preserves unrelated fields. @param {object} state Mutable workspace. @param {Array<string>} ids Visible selected IDs. @param {string} action Supported action. @param {string} value Requested target. @returns {number} Changed task count. */
export function applyBulkFields(state,ids,action,value){
  const selected=new Set(ids),tasks=state.tasks.filter(task=>selected.has(task.id));if(!tasks.length)return 0;
  if(tasks.some(task=>isClosedSprintTask(state,task)))throw Error("Completed sprint work is read-only. Select work in Backlog or an open sprint.");
  if(action==="assignee"&&!sharedAssignees(state,tasks).includes(value))throw Error("Choose someone who belongs to every selected project.");
  if(action==="sprint"){
    if(new Set(tasks.map(task=>task.project)).size!==1)throw Error("Select tasks from one project to move sprints.");
    if(value&&!(state.sprints||[]).some(sprint=>sprint.id===value&&sprint.project===tasks[0].project&&sprint.status!=="completed"))throw Error("Choose an open sprint in this project.");
    if(tasks.some(task=>(state.sprints||[]).some(sprint=>sprint.id===task.sprintId&&sprint.status==="completed")))throw Error("Completed sprint work cannot be moved. Select tasks in Backlog or an open sprint.");
  }
  if(!["assignee","sprint"].includes(action))throw Error("Choose a bulk action.");
  const field={assignee:"assignee",sprint:"sprintId"}[action],target=value;
  let count=0;for(const task of tasks){if((task[field]??(action==="sprint"?"":"Unassigned"))===target)continue;if(action==="sprint")assignSprint(state,task.id,value);else task[field]=target;task.lastMutationId=crypto.randomUUID();count++;}return count;
}

/** Binds optimistic bulk updates with scoped eligibility, rollback and Undo. @param {object} options State, UI, context, rendering, persistence and notices. @returns {Function} Removes listeners. */
export function bindBulkActions({getState,ui,getContext,render,save,onNotice}){
  /** Applies only tasks still visible in the active context. @param {MouseEvent} event Apply activation. */
  function click(event){const choice=event.target.closest?.("[data-bulk-kind]");if(choice&&Object.hasOwn(actions,choice.dataset.bulkKind)){ui.bulkAction=choice.dataset.bulkKind;render();document.querySelector(`[data-bulk-kind="${ui.bulkAction}"]`)?.focus({preventScroll:true});return;}if(!event.target.closest?.("[data-bulk-apply]"))return;const field=document.querySelector("#bulk-value");if(!field?.reportValidity())return;
    const state=getState(),before=structuredClone(state.tasks),visible=new Set(visibleWorkTasks(state,getContext()).map(task=>task.id)),ids=ui.selectedTasks.filter(id=>visible.has(id));
    let count;try{count=applyBulkFields(state,ids,ui.bulkAction,field.value);}catch(error){state.tasks=before;onNotice(error.message);return;}if(!count){onNotice("Selected tasks already have that value.");return;}
    const selection=ui.selectedTasks,restore=recordReversal({tasks:before},{tasks:structuredClone(state.tasks)});ui.selectedTasks=[];render();if(!save()){state.tasks=before;ui.selectedTasks=selection;render();return;}
    const message=ui.bulkAction==="assignee"?`assigned to ${field.value}`:`moved to ${state.sprints?.find(sprint=>sprint.id===field.value)?.title||"Backlog"}`;
    onNotice(`${count} ${count===1?"task":"tasks"} ${message}.`,()=>restore(getState()),{label:"Undo bulk update",done:"Bulk task update undone."});
  }
  document.addEventListener("click",click);return ()=>document.removeEventListener("click",click);
}
