import test from "node:test";
import assert from "node:assert/strict";
import {assignTask,taskAssigneeControl} from "../dist/features/task-assignees.js";
import {projectAssignees,normalizeAssignee} from "../dist/store.js";

/** Creates disjoint projects and an unassigned task. @returns {object} Workspace fixture. */
function fixture(){return {projects:[{id:"p",owner:"Owner",members:["Alice","Bob","Alice"]},{id:"other",members:["Eve"]}],tasks:[{id:"t",project:"p",key:"BLT-1",title:"Task",assignee:"Unassigned",points:5,status:"In review"}]};}
test("assignment begins with Unassigned and lists unique project members plus owner",()=>{
 const state=fixture();assert.deepEqual(projectAssignees(state,"p"),["Unassigned","Owner","Alice","Bob"]);
 assert.equal(normalizeAssignee(state,"p",undefined),"Unassigned");
 const html=taskAssigneeControl(state.tasks[0],state);assert(html.includes('value="Unassigned" selected'));assert(!html.includes('value="Eve"'));
});
test("assignment changes validate membership and preserve the rest of the task",()=>{
 const state=fixture(),before=structuredClone(state.tasks[0]);
 assert.equal(assignTask(state,"t","Eve"),false);assert.equal(assignTask(state,"missing","Alice"),false);
 assert.equal(assignTask(state,"t","Alice"),true);assert.deepEqual(state.tasks[0],{...before,assignee:"Alice"});
 assert.equal(assignTask(state,"t","Alice"),false);assert.equal(assignTask(state,"t","Unassigned"),true);
});

test("completed sprint assignments cannot be edited",()=>{
 const state=fixture();state.sprints=[{id:"closed",project:"p",status:"completed"}];state.tasks[0].sprintId="closed";
 assert.equal(assignTask(state,"t","Alice"),false);assert(taskAssigneeControl(state.tasks[0],state).includes("disabled"));
});
