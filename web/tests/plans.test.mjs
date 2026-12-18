import test from "node:test";
import assert from "node:assert/strict";
import {PLANS,currentPlan,annualCents,standardCents,guestWorkspace,noteBytes,assertProjectCapacity,assertSeatCapacity,assertNoteCapacity,assertPlanTransition} from "../dist/features/plans.js";
import {planReview} from "../dist/features/plan-review.js";
import {readImportFiles} from "../dist/features/imports.js";

/** Creates an empty local data model for transition tests. @returns {object} Workspace. */
function workspace(){return {projects:[],notes:[],messages:[],tasks:[],directs:[]};}

test("fixed launch offers use published standard rates and retain the same prices across renders",()=>{
  assert.equal(PLANS.premium.standardMonthlyCents,999);assert.equal(PLANS.business.standardMonthlyCents,2499);
  assert.equal(PLANS.premium.monthlyCents,999);assert.equal(PLANS.business.monthlyCents,2499);
  for(const plan of [PLANS.premium,PLANS.business]){
    assert.equal(plan.launchDiscount,0);
    assert.equal(standardCents(plan),plan.standardMonthlyCents);
    assert.equal(plan.monthlyCents,Math.round(plan.standardMonthlyCents*(100-plan.launchDiscount)/100));
    assert.equal(planReview(plan,false),planReview(plan,false));
    const standard=plan.standardMonthlyCents*12,launch=(plan.standardMonthlyCents-plan.monthlyCents)*12,annual=plan.monthlyCents*12-annualCents(plan);
    assert.equal(standard-launch-annual,annualCents(plan));
    const review=planReview(plan,true);assert(review.includes("Annual total"));assert(review.includes("Annual saving"));
    assert(!review.includes("data-cloud-action=\"signup\""));
  }
});
test("plan prices and annual invoices use one final cent rounding",()=>{assert.equal(annualCents(PLANS.premium),10499);assert.equal(annualCents(PLANS.business),27499);assert.equal(annualCents(PLANS.solo),29999);assert.equal(currentPlan().id,"guest");assert.equal(PLANS.guest.projects,1);assert.equal(PLANS.free.projects,5);assert.equal(PLANS.premium.projects,15);assert.equal(PLANS.business.projects,null);assert.equal(PLANS.business.members,50);assert.equal(PLANS.solo.members,50);});
test("project quotas retain old records but block new excess capacity",()=>{for(const plan of [PLANS.free]){const state=workspace();state.projects=Array.from({length:plan.projects},(_,index)=>({id:String(index),members:["You"]}));assert.throws(()=>assertProjectCapacity(state,plan));const next=structuredClone(state);assert.doesNotThrow(()=>assertPlanTransition(state,next,plan));next.projects.push({id:"extra",members:["You"]});assert.throws(()=>assertPlanTransition(state,next,plan));}assert.throws(()=>assertProjectCapacity({projects:[{id:"a"}]},PLANS.guest));assert.doesNotThrow(()=>assertProjectCapacity({projects:[]},PLANS.guest));assert.throws(()=>assertProjectCapacity({projects:Array.from({length:15},(_,i)=>({id:String(i)}))},PLANS.premium));assert.doesNotThrow(()=>assertProjectCapacity({projects:Array.from({length:14},(_,i)=>({id:String(i)}))},PLANS.premium));assert.doesNotThrow(()=>assertProjectCapacity({projects:Array(100).fill({})},PLANS.business));});
test("member quotas include the owner and reserved invitations",()=>{assert.doesNotThrow(()=>assertSeatCapacity(5,PLANS.free));assert.throws(()=>assertSeatCapacity(6,PLANS.free));assert.doesNotThrow(()=>assertSeatCapacity(15,PLANS.premium));assert.throws(()=>assertSeatCapacity(16,PLANS.premium));assert.doesNotThrow(()=>assertSeatCapacity(50,PLANS.business));assert.throws(()=>assertSeatCapacity(51,PLANS.business));const before=workspace(),next=workspace();next.projects=[{id:"p",members:["You"],pendingInvites:[{email:"guest@example.com",status:"pending"}]}];assert.throws(()=>assertPlanTransition(before,next,PLANS.guest));});
test("note quotas count UTF-8 formatting and comments, without double-counting text projections",()=>{assert.equal(noteBytes({body:"😀"}),4);assert.equal(noteBytes({body:"duplicate",html:"<p>A</p>"}),8);assert(noteBytes({body:"A",comments:[{body:"B"}]})>1);for(const plan of [PLANS.free,PLANS.premium,PLANS.business]){assert.doesNotThrow(()=>assertNoteCapacity({}, {body:"a".repeat(plan.noteBytes)},plan));assert.throws(()=>assertNoteCapacity({}, {body:"a".repeat(plan.noteBytes+1)},plan));}});
test("oversized existing notes may be retained or reduced but cannot grow",()=>{const old={body:"a".repeat(1_000_001)};assert.doesNotThrow(()=>assertNoteCapacity(old,old,PLANS.guest));assert.doesNotThrow(()=>assertNoteCapacity(old,{body:"a"},PLANS.guest));assert.throws(()=>assertNoteCapacity(old,{body:old.body+"b"},PLANS.guest));});
test("guest starts empty and cannot create conversations",()=>{const fresh=guestWorkspace({version:1,theme:"dark",projects:[{}],notes:[{}],messages:[{}]});assert.equal(fresh.projects.length,0);assert.equal(fresh.messages.length,0);assert.equal(fresh.profile.displayName,"Guest");assert.equal(fresh.theme,"dark");const before=workspace(),after=workspace();after.messages.push({body:"no"});assert.throws(()=>assertPlanTransition(before,after));});
test("file imports enforce tier-specific byte limits without truncating accepted data",async()=>{const result=await readImportFiles([new File(["a".repeat(1_000_001)],"too-big.txt"),new File(["😀".repeat(100)],"ok.txt")],()=>{},{maxFileBytes:PLANS.free.importBytes,maxNoteBytes:PLANS.free.noteBytes});assert.equal(result.notes.length,1);assert.equal(result.notes[0].body,"😀".repeat(100));assert.match(result.failures[0].reason,/1 MB/);});
