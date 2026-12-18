import test from "node:test";
import assert from "node:assert/strict";
import {PLANS} from "../dist/features/plans.js";
import {planFeatures,planFeatureList} from "../dist/features/plan-features.js";

test("every plan lists the same features with its actual capability flags",()=>{
 const names=planFeatures(PLANS.free).map(row=>row.name);
 for(const plan of [PLANS.guest,PLANS.free,PLANS.premium,PLANS.business,PLANS.solo]){
  assert.deepEqual(planFeatures(plan).map(row=>row.name),names);
  for(const row of planFeatures(plan))assert.equal(typeof row.included,"boolean");
 }
 for(const name of ["Direct messages","Standalone group chats","Encrypted vault"])assert.equal(planFeatures(PLANS.free).find(row=>row.name===name).included,false);
 assert.equal(planFeatures(PLANS.free).find(row=>row.name==="Send invitations").included,true);
 assert.equal(planFeatures(PLANS.business).find(row=>row.name==="Encrypted vault").included,true);
 assert.equal(planFeatures(PLANS.solo).find(row=>row.name==="Send invitations").included,true);
 assert.equal(planFeatures(PLANS.solo).find(row=>row.name==="Business controls").included,false);
 assert.equal(planFeatures(PLANS.business).find(row=>row.name==="Business controls").included,true);
 assert(planFeatureList(PLANS.free).includes("Not included"));
});
