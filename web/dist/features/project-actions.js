import {esc} from "../store.js";
import {createSprint,assignSprint,transitionSprint,addDevelopmentLink} from "./project-management.js";
import {mutationKey,markCommitted,wasCommitted} from "./mutation-keys.js";
import {recordReversal} from "./record-reversal.js";

/** Binds project forms independently from application routing and business rules. @param {object} options Host integration. @param {Function} options.getState Current workspace. @param {object} options.ui Screen filters. @param {Function} options.openDialog Host modal. @param {Function} options.save Persistence callback. @param {Function} options.onChange Rerenders route. @param {Function} options.onNotice Accessible feedback/Undo. @returns {Function} Removes listeners. */
export function bindProjectActions({getState,ui,openDialog,save,onChange,onNotice}) {
  /** Formats a native calendar input using the browser's local calendar day. @param {Date} day Calendar date. @returns {string} ISO date input value. */
  function localDate(day){return `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,"0")}-${String(day.getDate()).padStart(2,"0")}`;}
  /** Saves a project mutation, optionally offering targeted Undo for disruptive changes. @param {Function} mutate Mutation. @param {string} message Specific result. @param {object|null} notice Optional Undo presentation. @returns {boolean} Commit result. */
  function transaction(mutate,message,notice=null) {
    const state=getState(),previousSprint=ui.sprintId,before=structuredClone({sprints:state.sprints||[],tasks:state.tasks,developmentLinks:state.developmentLinks||[]});
    try{mutate(state);if(save()===false)throw Error("Changes could not be saved. Your existing project data was kept.");}
    catch(error){Object.assign(state,before);ui.sprintId=previousSprint;const node=document.querySelector("#project-action-error");if(node)node.textContent=error.message;else onNotice(error.message);return false;}
    const restore=notice?recordReversal(before,structuredClone({sprints:state.sprints||[],tasks:state.tasks,developmentLinks:state.developmentLinks||[]})):null;
    document.querySelector("#modal").close();onChange();if(notice)onNotice(message,()=>restore(getState()),notice);return true;
  }
  /** Opens project-specific creation or transition controls. @param {MouseEvent} event User action. */
  function click(event) {
    const button=event.target.closest?.("[data-action]");if(!button)return;
    const action=button.dataset.action,key=button.dataset.id,state=getState();
    if(action==="create-sprint") {
      const today=new Date(),end=new Date(today);end.setDate(end.getDate()+14);
      openDialog("Create sprint",`<form id="sprint-form" data-project="${esc(key)}"><label>Sprint name<input name="title" required maxlength="80" placeholder="Sprint ${1+(state.sprints?.filter(item=>item.project===key).length||0)}"></label><div class="form-two"><label>Start date<input name="start" type="date" required value="${localDate(today)}"></label><label>End date<input name="end" type="date" required value="${localDate(end)}"></label></div><p class="muted">Create a plan, assign work in Backlog, then start the sprint. One sprint can be active per project.</p><p id="project-action-error" role="status"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary">Create sprint</button></div></form>`);
    }
    if(action==="start-sprint")transaction(current=>transitionSprint(current,key,"start"),"Sprint started.");
    if(action==="complete-sprint") {
      const remaining=state.tasks.filter(task=>task.sprintId===key&&task.status!=="Done").length;
      openDialog("Complete sprint",`<form id="complete-sprint-form" data-id="${esc(key)}"><p>${remaining} unfinished work ${remaining===1?"item will":"items will"} return to Backlog. Completed work stays with the sprint.</p><p id="project-action-error" role="status"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary">Complete sprint</button></div></form>`);
    }
    if(action==="add-development-link")openDialog("Add development link",`<form id="development-link-form" data-project="${esc(key)}"><label>Name<input name="title" maxlength="100" required placeholder="Repository, designs, deployment…"></label><label>URL<input name="url" type="url" maxlength="2048" required placeholder="https://"></label><p id="project-action-error" role="status"></p><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Cancel</button><button class="button primary">Add link</button></div></form>`);
    if(action==="delete-development-link"){const link=state.developmentLinks?.find(item=>item.id===key);if(link)transaction(current=>{current.developmentLinks=current.developmentLinks.filter(item=>item.id!==key);},`Removed link “${link.title}”.`,{label:"Restore link",done:`Restored link “${link.title}”.`});}
  }
  /** Validates forms before committing project metadata. @param {SubmitEvent} event Submitted form. */
  function submit(event) {
    const form=event.target;if(!["sprint-form","complete-sprint-form","development-link-form"].includes(form.id))return;
    event.preventDefault();event.stopPropagation();if(wasCommitted(form)||!form.reportValidity())return;
    const operation=mutationKey(form,{kind:form.id,...Object.fromEntries(new FormData(form))});let committed=false;
    if(form.id==="sprint-form")committed=transaction(state=>{const sprint=createSprint(state,form.dataset.project,Object.fromEntries(new FormData(form)));sprint.clientMutationId=operation;ui.sprintId=sprint.id;},"Sprint created. Assign work from Backlog.");
    if(form.id==="complete-sprint-form"){const sprint=getState().sprints.find(item=>item.id===form.dataset.id);committed=transaction(state=>{transitionSprint(state,form.dataset.id,"complete").lastMutationId=operation;},`Completed “${sprint.title}”. Unfinished work returned to Backlog.`,{label:"Reopen sprint",done:`Reopened “${sprint.title}” and restored its unfinished work.`});}
    if(form.id==="development-link-form")committed=transaction(state=>{addDevelopmentLink(state,form.dataset.project,form.elements.title.value,form.elements.url.value).clientMutationId=operation;},"Development link added.");
    if(committed)markCommitted(form);
  }
  /** Assigns same-project sprint membership and updates the selected sprint filter. @param {Event} event Select change. */
  function change(event) {
    const field=event.target;
    if(field.id==="project-sprint-filter"){ui.sprintId=field.value;ui.selectedTasks=[];onChange();}
    if(field.matches("[data-task-sprint]")){if(!transaction(state=>{assignSprint(state,field.dataset.taskSprint,field.value);state.tasks.find(task=>task.id===field.dataset.taskSprint).lastMutationId=mutationKey(field,{sprint:field.value});},"Sprint assignment updated."))onChange();}
  }
  document.addEventListener("click",click);document.addEventListener("submit",submit);document.addEventListener("change",change);
  return ()=>{document.removeEventListener("click",click);document.removeEventListener("submit",submit);document.removeEventListener("change",change);};
}
