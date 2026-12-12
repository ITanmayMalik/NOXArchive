import test from "node:test";
import assert from "node:assert/strict";
import {workspaceUpdates,outgoingInvitations,cancelOutgoingInvitation} from "../dist/features/workspace-updates.js";
import {invitationInbox} from "../dist/features/invitation-inbox.js";
import {projectSeats} from "../dist/features/plans.js";

/** Creates local project/task records without synthetic event history. @returns {object} Workspace fixture. */
function fixture(){return {projects:[{id:"p",name:"Project",owner:"You",members:["You"],pendingInvites:[{id:"i",email:"person@example.com",status:"pending",createdAt:1}]}],tasks:[{id:"t",key:"BLT-1",title:"Task",project:"p",status:"Not started",points:3,assignee:"Unassigned"}],notes:[],sprints:[],activity:[]};}
test("updates record actual semantic saves, not unchanged records or metadata",()=>{
 const before=fixture(),next=structuredClone(before);assert.deepEqual(workspaceUpdates(before,next,100),[]);
 next.tasks[0].lastMutationId="metadata";assert.deepEqual(workspaceUpdates(before,next,100),[]);
 next.tasks[0].status="Done";const events=workspaceUpdates(before,next,100);assert.equal(events.length,1);assert(events[0].detail.includes("Status: Done"));assert.equal(events[0].source,"local");assert.equal(events[0].readAt,null);assert.equal(before.activity.length,0);
 next.activity=events;const committed=structuredClone(next);next.activity[0].readAt=150;assert.equal(workspaceUpdates(committed,next,150)[0].readAt,150);
});
test("successive changes coalesce per subject and remain bounded",()=>{
 const before=fixture(),next=structuredClone(before);next.tasks[0].points=5;next.activity=workspaceUpdates(before,next,100);const id=next.activity[0].id,committed=structuredClone(next);next.tasks[0].points=8;next.activity=workspaceUpdates(committed,next,200);assert.equal(next.activity.length,1);assert.equal(next.activity[0].id,id);assert(next.activity[0].detail.includes("8"));
 next.activity=Array.from({length:200},(_,index)=>({id:String(index),at:index}));assert.equal(workspaceUpdates(next,next,300).length,150);
});
test("pending cancellation checks ownership, is idempotent, and releases a reserved seat",()=>{
 const state=fixture();assert.equal(projectSeats(state.projects[0]),2);assert.equal(outgoingInvitations(state)[0].canCancel,true);
 assert.equal(cancelOutgoingInvitation(state,"p","i",10),true);assert.equal(projectSeats(state.projects[0]),1);assert.equal(cancelOutgoingInvitation(state,"p","i",11),false);
 state.projects[0].owner="Someone else";state.projects[0].pendingInvites[0].status="pending";assert.equal(cancelOutgoingInvitation(state,"p","i"),false);assert.equal(outgoingInvitations(state)[0].canCancel,false);
});
test("inbox escapes untrusted fields and does not invent incoming invitations or delivery",()=>{
 const state=fixture();state.projects[0].pendingInvites[0].email='<img src=x onerror=alert(1)>';
 const outgoing=invitationInbox(state,"outgoing");assert(outgoing.includes("&lt;img"));assert(outgoing.includes("Not sent"));assert(!outgoing.includes('<img src=x'));
 const incoming=invitationInbox(state,"incoming");assert(incoming.includes("No incoming invitations"));assert(incoming.includes("account invitations are connected"));
});
