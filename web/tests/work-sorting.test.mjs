import test from "node:test";
import assert from "node:assert/strict";
import {sortWorkTasks,sortHeading} from "../dist/features/work-sorting.js";

/** Supplies tasks with intentionally different natural, numeric and workflow orders. @returns {object} Workspace fixture. */
function fixture(){return {sprints:[{id:"s10",title:"Sprint 10"},{id:"s2",title:"Sprint 2"}],tasks:[
 {id:"a",key:"BLT-10",title:"Zebra",type:"Quality",status:"Done",assignee:"Zoe",points:13,sprintId:"s10"},
 {id:"b",key:"BLT-2",title:"Alpha",type:"Feature",status:"In progress",assignee:"Alex",points:2,sprintId:"s2"},
 {id:"c",key:"BLT-3",title:"Beta",type:"Feature",status:"Not started",assignee:"Maya",points:5}
]};}
test("all task columns sort by their actual numeric, text or workflow values",()=>{
 const state=fixture(),before=structuredClone(state),expected={type:["b","c","a"],key:["b","c","a"],summary:["b","c","a"],status:["c","b","a"],assignee:["b","c","a"],points:["b","c","a"],sprint:["c","b","a"]};
 for(const [column,ids]of Object.entries(expected)){
  assert.deepEqual(sortWorkTasks(state.tasks,state,{column,direction:"asc"}).map(task=>task.id),ids,column);
  if(column!=="type")assert.deepEqual(sortWorkTasks(state.tasks,state,{column,direction:"desc"}).map(task=>task.id),[...ids].reverse(),column);
 }
 assert.deepEqual(state,before);
});
test("equal values retain manual order in both directions and invalid sorting is ignored",()=>{
 const state=fixture();state.tasks.forEach(task=>task.points=3);
 for(const direction of ["asc","desc"])assert.deepEqual(sortWorkTasks(state.tasks,state,{column:"points",direction}),state.tasks);
 assert.equal(sortWorkTasks(state.tasks,state,{column:"unknown",direction:"asc"}),state.tasks);
});
test("sort headers announce the active direction and next keyboard action",()=>{
 const heading=sortHeading("points",{column:"points",direction:"asc"});
 assert(heading.includes('aria-sort="ascending"'));assert(heading.includes('aria-label="Sort by Points, descending"'));assert(heading.includes('type="button"'));
 assert(sortHeading("key",{}).includes('aria-sort="none"'));
});
