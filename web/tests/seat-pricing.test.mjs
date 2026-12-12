import test from "node:test";
import assert from "node:assert/strict";
import {PLANS} from "../dist/features/plans.js";
import {seatQuote,paidSeatCount} from "../dist/features/seat-pricing.js";
import {planReview} from "../dist/features/plan-review.js";

test("Business totals multiply exact unit invoices, not rounded monthly equivalents",()=>{
 assert.deepEqual(seatQuote(PLANS.business,false,5),{quantity:5,unit:2499,subtotal:12495,discountPercent:0,discount:0,total:12495});
 assert.deepEqual(seatQuote(PLANS.business,true,5),{quantity:5,unit:27499,subtotal:137495,discountPercent:0,discount:0,total:137495});
 assert(planReview(PLANS.business,true,5).includes("$1374.95"));
});
test("paid seats reject invalid capacity and multiple flat-rate subscriptions",()=>{
 for(const n of [0,1,-1,1.5,"2",NaN,Infinity,100])assert.throws(()=>paidSeatCount(PLANS.business,n));
 for(const p of [PLANS.premium,PLANS.solo])assert.throws(()=>paidSeatCount(p,2));
 assert.equal(paidSeatCount(PLANS.business,2),2);
});

test("team savings begin at eleven seats and apply after annual pricing",()=>{
 assert.equal(seatQuote(PLANS.business,false,10).discount,0);
 assert.equal(seatQuote(PLANS.business,false,11).total,24740);
 assert.equal(seatQuote(PLANS.business,true,11).total,272240);
 assert.equal(seatQuote(PLANS.business,true,99).quantity,99);
 assert.equal(seatQuote(PLANS.premium,false).discount,0);
 assert.equal(seatQuote(PLANS.business,false).quantity,2);
});
