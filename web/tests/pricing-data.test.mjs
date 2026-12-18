import test from "node:test";
import assert from "node:assert/strict";
import { PLANS } from "../dist/features/plans.js";
import { pricingBreakdown } from "../dist/features/pricing-data.js";

test("sequential launch and annual savings reconcile exactly and do not add percentages",()=>{
  const premium=pricingBreakdown(PLANS.premium,true),business=pricingBreakdown(PLANS.business,true);
  assert.equal(premium.total,10499);assert.equal(premium.totalSaving,1489);assert.equal(premium.savingPercent,12.4);
  assert.equal(business.total,27499);assert.equal(business.totalSaving,2489);assert.equal(business.savingPercent,8.3);
  for(const [plan,bill] of [[PLANS.premium,premium],[PLANS.business,business]]) {
    assert.equal(bill.standard-bill.launchSaving-bill.annualSaving,bill.total);
    assert.equal(bill.launchSaving+bill.annualSaving,bill.totalSaving);
    assert.equal(bill.savingPercent,plan.annualDiscount);
    assert.equal(pricingBreakdown(plan,false).annualSaving,0);
  }
  assert.equal(pricingBreakdown(PLANS.free,true).savingPercent,0);
});

 test("Solo keeps CA$29.99/mo & CA$299.99/yr, 5 GB pooled storage, 50/project, and excludes Business admin controls",()=>{
  assert.equal(PLANS.solo.monthlyCents,2999);
  assert.equal(pricingBreakdown(PLANS.solo,true).total,29999);
  assert.equal(PLANS.solo.annualRenewalCents,undefined);
  assert.equal(PLANS.solo.members,50);
  assert.equal(PLANS.solo.projects,null);
  assert.equal(PLANS.solo.storageBytes,5_000_000_000);
  assert.equal(PLANS.business.storageBytes,10_000_000_000);
  assert.equal(PLANS.solo.businessControls,false);
  assert.equal(PLANS.business.businessControls,true);
 });
