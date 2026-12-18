import test from "node:test";
import assert from "node:assert/strict";
import {PLANS,accountProjectCount,assertProjectCapacity,assertPlanTransition,assertAccountFeature} from "../dist/features/plans.js";
import {projectDraft} from "../dist/features/project-create-data.js";

test("Free counts owned and joined projects together (up to 5) and preserves over-limit existing data",()=>{
 const state={projects:[{id:"own1"},{id:"own2"},{id:"own3"},{id:"joined1",cloudChatOnly:true},{id:"joined2",cloudChatOnly:true}],notes:[],messages:[]};
 assert.equal(accountProjectCount(state),5);
 assert.throws(()=>assertProjectCapacity(state,PLANS.free),/Owned and joined/);
 assert.doesNotThrow(()=>assertPlanTransition(state,structuredClone(state),PLANS.free));
 const next=structuredClone(state);next.projects.push({id:"sixth"});
 assert.throws(()=>assertPlanTransition(state,next,PLANS.free));
});
test("Free allows project chats and invitations but blocks DMs, standalone groups and vault",()=>{
 for(const feature of ["directMessages","standaloneGroups","vault"])assert.throws(()=>assertAccountFeature(feature,PLANS.free));
 assert.equal(PLANS.free.chats,true);
 assert.equal(PLANS.free.invitations,true);
 assert.doesNotThrow(()=>assertAccountFeature("invitations",PLANS.free));
 assert.doesNotThrow(()=>projectDraft({name:"x",emails:"a@example.com"},{projects:[]},PLANS.free));
 assert.throws(()=>projectDraft({name:"x",emails:"a@example.com"},{projects:[]},PLANS.guest),/cannot send invitations/);
 assert.doesNotThrow(()=>assertAccountFeature("directMessages",PLANS.premium));
});
