import test from "node:test";
import assert from "node:assert/strict";
import {applyBulkFields,sharedAssignees,bulkActions} from "../dist/features/work-bulk-actions.js";

/** Creates two projects with shared and distinct members. @returns {object} Workspace. */
function fixture(){return {projects:[{id:"p",members:["Alice","Bob"]},{id:"q",members:["Alice","Eve"]}],sprints:[{id:"s",project:"p",title:"Sprint 1",status:"planned"},{id:"closed",project:"p",title:"Old",status:"completed"}],tasks:[{id:"a",project:"p",assignee:"Unassigned",points:2,status:"In review"},{id:"b",project:"p",assignee:"Bob",points:3,status:"Done"},{id:"c",project:"q",assignee:"Eve",points:5,status:"Not started"}]};}
test("bulk assignments use shared membership and estimates preserve workflow and unrelated tasks",()=>{
 const state=fixture();assert.deepEqual(sharedAssignees(state,state.tasks),["Unassigned","Alice"]);
 assert.throws(()=>applyBulkFields(state,["a","c"],"assignee","Bob"));
 assert.equal(applyBulkFields(state,["a","b"],"assignee","Alice"),2);
 assert.equal(applyBulkFields(state,["a","b"],"assignee","Alice"),0);assert.equal(state.tasks[1].status,"Done");
 assert.throws(()=>applyBulkFields(state,["a"],"points","8"),"points are edited inline, not in bulk");
});
test("sprint batches reject foreign and closed destinations before mutating any record",()=>{
 const state=fixture(),before=structuredClone(state);
 assert.throws(()=>applyBulkFields(state,["a","c"],"sprint","s"));assert.throws(()=>applyBulkFields(state,["a","b"],"sprint","closed"));assert.deepEqual(state,before);
 assert.equal(applyBulkFields(state,["a","b"],"sprint","s"),2);assert.equal(state.tasks[0].points,2);assert.equal(state.tasks[1].status,"Done");
 assert.equal(applyBulkFields(state,["a","b"],"sprint",""),2);
 state.tasks[1].sprintId="closed";const snapshot=structuredClone(state);assert.throws(()=>applyBulkFields(state,["a","b"],"sprint","s"));assert.deepEqual(state,snapshot);
});
test("bulk action choices expose accessible controls and explain mixed-project sprint restrictions",()=>{
 const state=fixture();for(const action of ["status","assignee","sprint"]){const html=bulkActions(state.tasks,state,{bulkAction:action});assert(html.includes('aria-label="Bulk action"'));assert(html.includes('Clear selection'));}
 const html=bulkActions(state.tasks,state,{bulkAction:"sprint"});
 assert(html.includes('Select tasks from one project'));
 assert(!html.includes('id="bulk-action-kind"'));
 for(const action of ["status","assignee","sprint"])assert(html.includes(`data-bulk-kind="${action}"`));
});

test("all bulk fields protect completed sprint history before changing any selected task",()=>{
 const state=fixture();state.tasks[1].sprintId="closed";const before=structuredClone(state);
 for(const [action,value]of [["assignee","Alice"],["sprint",""]]){assert.throws(()=>applyBulkFields(state,["a","b"],action,value));assert.deepEqual(state,before);}
});
