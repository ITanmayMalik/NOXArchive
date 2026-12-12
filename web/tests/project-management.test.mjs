import test from "node:test";
import assert from "node:assert/strict";
import {createSprint,assignSprint,transitionSprint,addDevelopmentLink} from "../dist/features/project-management.js";
/** Provides isolated project records with different task owners and estimates. @returns {object} Test workspace. */
function workspace(){return {projects:[{id:"p"},{id:"other"}],tasks:[{id:"one",project:"p",status:"Done",points:8},{id:"two",project:"p",status:"In progress",points:3},{id:"three",project:"other",status:"Not started",points:13}]};}
test("sprints validate calendar dates and cannot accept another project's tasks",()=>{
  const state=workspace();assert.throws(()=>createSprint(state,"p",{title:"Bad",start:"2026-02-30",end:"2026-03-01"}));
  const sprint=createSprint(state,"p",{title:"Release",start:"2026-12-01",end:"2026-12-14"});assert.throws(()=>assignSprint(state,"three",sprint.id));assert.equal(assignSprint(state,"one",sprint.id),true);
});
test("starting requires assigned work and limits each project to one active sprint",()=>{
  const state=workspace(),fields={title:"Release",start:"2026-12-01",end:"2026-12-14"},first=createSprint(state,"p",fields),second=createSprint(state,"p",fields);
  assert.throws(()=>transitionSprint(state,first.id,"start"));assignSprint(state,"one",first.id);assignSprint(state,"two",second.id);transitionSprint(state,first.id,"start");assert.throws(()=>transitionSprint(state,second.id,"start"));
});
test("completing retains finished work and returns unfinished estimates to backlog",()=>{
  const state=workspace(),sprint=createSprint(state,"p",{title:"Release",start:"2026-12-01",end:"2026-12-14"});assignSprint(state,"one",sprint.id);assignSprint(state,"two",sprint.id);transitionSprint(state,sprint.id,"start");transitionSprint(state,sprint.id,"complete");
  assert.equal(state.tasks[0].sprintId,sprint.id);assert.equal(state.tasks[1].sprintId,"");assert.equal(sprint.completedPoints,8);assert.equal(sprint.unfinishedPoints,3);assert.throws(()=>assignSprint(state,"two",sprint.id));
});
test("development links reject executable and credential-bearing URLs",()=>{const state=workspace();for(const url of ["javascript:alert(1)","https://user:secret@example.com"])assert.throws(()=>addDevelopmentLink(state,"p","Unsafe",url));assert.equal(addDevelopmentLink(state,"p","Repository","https://example.com/repo").url,"https://example.com/repo");});
