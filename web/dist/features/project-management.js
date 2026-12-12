import {id,totals} from "../store.js";

/** Identifies work retained in a completed sprint's historical snapshot. @param {object} state Workspace. @param {object} task Work item. @returns {boolean} Whether editing would change completed sprint history. */
export function isClosedSprintTask(state,task){return !!task?.sprintId&&(state.sprints||[]).some(sprint=>sprint.id===task.sprintId&&sprint.status==="completed");}

/** Validates a real calendar date from a native date input. @param {string} value ISO date. @returns {boolean} Whether the day exists. */
function validDate(value) {return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}

/** Creates a bounded local sprint attached to an existing project. @param {object} state Workspace. @param {string} project Project ID. @param {object} fields Sprint name and dates. @returns {object} Created sprint. */
export function createSprint(state,project,{title,start,end}) {
  if(!state.projects.some(item=>item.id===project))throw Error("This project no longer exists.");
  title=String(title||"").trim();if(!title||title.length>80)throw Error("Enter a sprint name of up to 80 characters.");
  if(!validDate(start)||!validDate(end)||end<start)throw Error("Choose valid sprint dates with an end date on or after its start date.");
  const sprint={id:id(),project,title,start,end,status:"planned"};state.sprints ||= [];state.sprints.push(sprint);return sprint;
}

/** Assigns a task only to a planned or active sprint in the same project. @param {object} state Workspace. @param {string} taskId Task ID. @param {string} sprintId Target sprint or empty backlog. @returns {boolean} Whether the assignment changed. */
export function assignSprint(state,taskId,sprintId) {
  const task=state.tasks.find(item=>item.id===taskId);if(!task)throw Error("This work item no longer exists.");
  if(isClosedSprintTask(state,task))throw Error("Completed sprint work is read-only. Reopen the sprint before moving its tasks.");
  if(sprintId){const sprint=state.sprints?.find(item=>item.id===sprintId);if(!sprint||sprint.project!==task.project||sprint.status==="completed")throw Error("Choose an open sprint in this work item's project.");}
  if((task.sprintId||"")===sprintId)return false;task.sprintId=sprintId;
  // A story carries its tasks with it; tasks already locked in a completed sprint stay put.
  if(!task.parent)for(const child of state.tasks)if(child.parent===task.id&&!isClosedSprintTask(state,child))child.sprintId=sprintId;
  return true;
}

/** Starts or completes a local sprint while retaining finished work and returning unfinished work to backlog. @param {object} state Workspace. @param {string} sprintId Sprint ID. @param {string} action Start or complete. @returns {object} Updated sprint. */
export function transitionSprint(state,sprintId,action) {
  const sprint=state.sprints?.find(item=>item.id===sprintId);if(!sprint)throw Error("This sprint no longer exists.");
  const tasks=state.tasks.filter(task=>task.project===sprint.project&&task.sprintId===sprint.id);
  if(action==="start") {
    if(sprint.status!=="planned")throw Error("Only planned sprints can be started.");
    if(state.sprints.some(item=>item.project===sprint.project&&item.status==="active"))throw Error("Complete this project's active sprint before starting another.");
    if(!tasks.length)throw Error("Assign at least one work item to this sprint in Backlog before starting it.");
    sprint.status="active";sprint.startedAt=Date.now();sprint.startingPoints=totals(tasks).total;
  } else if(action==="complete") {
    if(sprint.status!=="active")throw Error("Only the active sprint can be completed.");
    sprint.status="completed";sprint.completedAt=Date.now();sprint.completedPoints=totals(tasks).done;sprint.unfinishedPoints=totals(tasks).remaining;
    tasks.filter(task=>task.status!=="Done").forEach(task=>task.sprintId="");
  } else throw Error("Unknown sprint action.");return sprint;
}

/** Adds a human-named HTTPS/HTTP reference without accepting executable or credential-bearing URLs. @param {object} state Workspace. @param {string} project Project ID. @param {string} title Link name. @param {string} value User URL. @returns {object} Created reference. */
export function addDevelopmentLink(state,project,title,value) {
  if(!state.projects.some(item=>item.id===project))throw Error("This project no longer exists.");
  let url;try{url=new URL(value);}catch{throw Error("Enter a valid https or http URL.");}
  if(!["https:","http:"].includes(url.protocol)||url.username||url.password)throw Error("Use an https or http URL without embedded login details.");
  title=String(title||"").trim();if(!title||title.length>100||url.href.length>2048)throw Error("Use a link name up to 100 characters and a URL up to 2,048 characters.");
  const link={id:id(),project,title,url:url.href};state.developmentLinks ||= [];state.developmentLinks.push(link);return link;
}
