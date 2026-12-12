/** Accepts only finite nonnegative effort values. @param {unknown} value Estimate. @returns {number} Story points. */
function points(value){const number=Number(value);return Number.isFinite(number)&&number>0?number:0;}

/** Aggregates actual sprint scope, preserving unfinished work at close after its return to backlog. @param {object} state Workspace. @param {object} sprint Sprint record. @returns {object} Scope, completed and remaining points. */
export function sprintEffort(state,sprint){
  if(sprint.status==="completed"&&Number.isFinite(sprint.completedPoints)&&Number.isFinite(sprint.unfinishedPoints)){const completed=points(sprint.completedPoints),remaining=points(sprint.unfinishedPoints);return {scope:completed+remaining,completed,remaining};}
  const tasks=state.tasks.filter(task=>task.project===sprint.project&&task.sprintId===sprint.id),scope=tasks.reduce((sum,task)=>sum+points(task.points),0),completed=tasks.filter(task=>task.status==="Done").reduce((sum,task)=>sum+points(task.points),0);
  return {scope,completed,remaining:scope-completed};
}

/** Produces immutable history additions for an atomic workspace save, without inventing prior snapshots. @param {object} state Workspace. @param {number} now Recording time. @returns {Array<object>} Sprints with appended changed-effort snapshots. */
export function captureSprintHistory(state,now=Date.now()){
  return state.sprints.map(sprint=>{const history=Array.isArray(sprint.effortHistory)?sprint.effortHistory:[],effort=sprintEffort(state,sprint),last=history.at(-1);if(last&&last.status===sprint.status&&last.scope===effort.scope&&last.completed===effort.completed&&last.remaining===effort.remaining)return sprint;return {...sprint,effortHistory:[...history,{at:now,status:sprint.status,...effort}]};});
}

/** Builds a chart model from dated observations, with no inferred pre-recording actual values. @param {object} state Workspace. @param {object} sprint Sprint. @param {number} now Current time. @returns {object} Bounded chart axes and actual/ideal series. */
export function sprintBurndown(state,sprint,now=Date.now()){
  const effort=sprintEffort(state,sprint),parse=value=>Date.parse(`${value}T00:00:00Z`),start=Number.isFinite(parse(sprint.start))?parse(sprint.start):now,endDate=parse(sprint.end),end=Number.isFinite(endDate)?Math.max(start+86400000,endDate+86399999):start+86400000;
  const history=(Array.isArray(sprint.effortHistory)?sprint.effortHistory:[]).filter(item=>Number.isFinite(item.at)&&item.at<=now&&[item.scope,item.completed,item.remaining].every(value=>Number.isFinite(value)&&value>=0));
  const actual=history.filter(item=>item.status!=="planned"&&(!Number.isFinite(sprint.startedAt)||item.at>=sprint.startedAt)).sort((a,b)=>a.at-b.at);
  if(sprint.status!=="planned"&&(!actual.length||actual.at(-1).remaining!==effort.remaining||actual.at(-1).scope!==effort.scope))actual.push({at:now,status:sprint.status,...effort});
  if(actual.length&&sprint.status==="active"&&actual.at(-1).at<now)actual.push({...actual.at(-1),at:now,current:true});
  const baseline=Number.isFinite(sprint.startingPoints)&&sprint.startingPoints>=0?sprint.startingPoints:(history.find(item=>item.status==="active")?.scope??effort.scope);
  const axisStart=Math.min(start,actual[0]?.at??start),axisEnd=Math.max(end,actual.at(-1)?.at??end,axisStart+86400000),maximum=Math.max(1,baseline,effort.scope,...actual.map(item=>item.remaining));
  return {sprint,effort,baseline,start,end,axisStart,axisEnd,maximum,actual,hasRecordedHistory:history.some(item=>item.status!=="planned")};
}



