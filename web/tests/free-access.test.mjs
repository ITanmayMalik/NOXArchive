import test from "node:test";
import assert from "node:assert/strict";
import {PLANS,accountProjectCount,assertProjectCapacity,assertPlanTransition,assertAccountFeature} from "../dist/features/plans.js";
import {projectDraft} from "../dist/features/project-create-data.js";

test("Free counts owned and joined projects together and preserves over-limit existing data",()=>{
 const state={projects:[{id:"own"},{id:"joined1",cloudChatOnly:true},{id:"joined2",cloudChatOnly:true}],notes:[],messages:[]};
 assert.equal(accountProjectCount(state),3);
 assert.throws(()=>assertProjectCapacity(state,PLANS.free),/Owned and joined/);
 assert.doesNotThrow(()=>assertPlanTransition(state,structuredClone(state),PLANS.free));
 const next=structuredClone(state);next.projects.push({id:"fourth"});
 assert.throws(()=>assertPlanTransition(state,next,PLANS.free));
});
test("Free cannot send invitations, use DMs, groups or vault regardless of project host",()=>{
 for(const feature of ["directMessages","invitations","standaloneGroups","vault"])assert.throws(()=>assertAccountFeature(feature,PLANS.free));
 assert.equal(PLANS.free.chats,false);
 assert.throws(()=>projectDraft({name:"x",emails:"a@example.com"},{projects:[]},PLANS.free),/does not support inviting/);
 assert.doesNotThrow(()=>assertAccountFeature("directMessages",PLANS.premium));
});
