import {assignSprint} from "./project-management.js";

/** Moves work between open planning groups without changing workflow or estimates. @param {object} state Workspace. @param {string} taskId Work identity. @param {string} sprintId Target sprint or empty backlog. @param {string} projectId Target project. @param {string|null} beforeId Optional insertion row in the destination. @returns {boolean} Whether assignment or order changed. */
export function moveTaskToSprint(state,taskId,sprintId,projectId,beforeId=null){
  const task=state.tasks.find(item=>item.id===taskId);
  if(!task||task.project!==projectId||beforeId===taskId)return false;
  if(state.sprints?.some(sprint=>sprint.id===task.sprintId&&sprint.status==="completed"))return false;
  const target=beforeId?state.tasks.find(item=>item.id===beforeId):null;
  if(beforeId&&(!target||target.project!==projectId||(target.sprintId||"")!==sprintId))return false;
  const original=JSON.stringify(state.tasks);
  assignSprint(state,taskId,sprintId);
  const remaining=state.tasks.filter(item=>item.id!==taskId);
  const position=target?remaining.findIndex(item=>item.id===target.id):remaining.findLastIndex(item=>item.project===projectId&&(item.sprintId||"")===sprintId)+1;
  remaining.splice(position,0,task);state.tasks=remaining;
  return original!==JSON.stringify(state.tasks);
}
