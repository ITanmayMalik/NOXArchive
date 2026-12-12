import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import Stripe from "stripe";
import {randomUUID} from "node:crypto";
import {createBillingService} from "../billing-service.mjs";
import {billingConfig,expectedPrice,validateStripePrice} from "../billing-config.mjs";

/** Supplies secret-free fake settings for offline contract tests. @returns {object} Billing config. */
function configuration(){return {ready:true,missing:[],secret:"sk_test_mock",webhookSecret:"whsec_mock",project:"test",currency:"usd",origin:"http://127.0.0.1:4173",prices:{premium:{monthly:"price_premium_m",annual:"price_premium_y"},business:{monthly:"price_business_m",annual:"price_business_y"}}};}
/** Provides in-memory provider adapters, retaining real SDK signature verification. @returns {object} Test service and captured records. */
function fixture(){const config=configuration(),records=new Map(),stripe=new Stripe(config.secret),price={id:"price_premium_m",active:true,type:"recurring",unit_amount:999,currency:"usd",recurring:{interval:"month",interval_count:1}},subscription={object:"subscription",id:"sub_example",customer:"cus_example",status:"active",metadata:{bulletinUid:"u1"},items:{data:[{quantity:1,price}]}};let open=[],active=[],creates=0,lastCheckout;
  stripe.prices.retrieve=async()=>price;stripe.customers.create=async()=>({id:"cus_example"});stripe.subscriptions.list=async()=>({data:active});stripe.subscriptions.retrieve=async()=>subscription;stripe.checkout.sessions.list=async()=>({data:open});stripe.checkout.sessions.create=async data=>{creates++;lastCheckout=structuredClone(data);const session={url:"https://checkout.stripe.com/c/pay/test",metadata:data.metadata};open.push(session);return session;};stripe.billingPortal.sessions.create=async()=>({url:"https://billing.stripe.com/test"});
  const firebase={verify:async()=>({uid:"u1",email:"user@example.com"}),read:async path=>records.get(path)||null,transaction:async(paths,update)=>{const result=update(paths.map(path=>records.get(path)||null));for(const write of result.writes)records.set(write.path,structuredClone(write.value));return result.value;}};
  return {service:createBillingService({config,stripe,firebase}),config,records,stripe,price,subscription,get creates(){return creates;},get lastCheckout(){return lastCheckout;},activate(){active=[subscription];open=[];},cancel(){subscription.status="canceled";active=[];}};
}
/** Runs a handler on an isolated ephemeral port without real network providers. @param {object} service Billing handler. @param {Function} run Assertions using the local URL. @returns {Promise<void>} Test completion. */
async function server(service,run){const listener=http.createServer((request,response)=>service.handle(request,response,new URL(request.url,"http://localhost")).then(owned=>{if(!owned){response.writeHead(404);response.end();}}));await new Promise(resolve=>listener.listen(0,"127.0.0.1",resolve));try{await run(`http://127.0.0.1:${listener.address().port}`);}finally{await new Promise(resolve=>listener.close(resolve));}}
test("billing stays disabled without verified fulfillment and private configuration",async()=>{const config=billingConfig({});assert.equal(config.ready,false);assert(config.missing.includes("BILLING_FEATURES_READY"));await server(createBillingService({config}),async base=>{assert.equal((await fetch(base+"/api/billing/checkout",{method:"POST"})).status,503);const status=await(await fetch(base+"/api/billing/status")).json();assert.equal(status.configured,false);assert.equal(status.provider,"stripe");assert.equal(JSON.stringify(status).includes("sk_test"),false);});});
test("catalog validation uses exact invoice amounts and intervals",()=>{const config=configuration();assert.equal(expectedPrice(config,"premium","annual").amount,10499);assert.equal(expectedPrice(config,"business","annual").amount,27499);assert.throws(()=>expectedPrice(config,"guest","monthly"));assert.throws(()=>validateStripePrice({id:"price_premium_m",active:true,type:"recurring",unit_amount:1,currency:"usd",recurring:{interval:"month",interval_count:1}},expectedPrice(config,"premium","monthly")));});
test("checkout requires an account and reuses an open checkout instead of double subscribing",async()=>{const context=fixture();await server(context.service,async base=>{assert.equal((await fetch(base+"/api/billing/checkout",{method:"POST"})).status,401);const options={method:"POST",headers:{Authorization:`Bearer ${"a".repeat(40)}`,"Content-Type":"application/json",Origin:context.config.origin},body:JSON.stringify({plan:"premium",cycle:"monthly",requestId:randomUUID(),uid:"attacker",price:"price_bad"})};let response=await fetch(base+"/api/billing/checkout",options);assert.equal(response.status,200);assert.equal((await response.json()).url,"https://checkout.stripe.com/c/pay/test");response=await fetch(base+"/api/billing/checkout",options);assert.equal(response.status,200);assert.equal(context.creates,1);assert.equal(context.records.get("billingCustomers/u1").customerId,"cus_example");assert.equal(context.records.has("billingCustomers/attacker"),false);context.activate();response=await fetch(base+"/api/billing/checkout",options);assert.equal(response.status,409);});});
test("only signed webhooks grant paid access, with durable deduplication and cancellation downgrade",async()=>{const context=fixture();context.records.set("billingCustomers/u1",{customerId:"cus_example"});context.activate();await server(context.service,async base=>{assert.equal((await fetch(base+"/api/billing/webhook",{method:"POST",body:"{}"})).status,400);const event={id:"evt_example1",type:"customer.subscription.updated",livemode:false,data:{object:context.subscription}};
  /** Sends a genuinely SDK-signed test webhook to the local handler. @param {object} item Event fixture. @returns {Promise<Response>} HTTP result. */
  async function webhook(item){const payload=JSON.stringify(item),signature=context.stripe.webhooks.generateTestHeaderString({payload,secret:context.config.webhookSecret});return fetch(base+"/api/billing/webhook",{method:"POST",headers:{"stripe-signature":signature},body:payload});}
  assert.equal((await webhook(event)).status,200);assert.equal(context.records.get("billingAccounts/u1").plan,"premium");const count=context.records.size;assert.equal((await webhook(event)).status,200);assert.equal(context.records.size,count);context.cancel();assert.equal((await webhook({...event,id:"evt_example2",type:"customer.subscription.deleted",data:{object:context.subscription}})).status,200);assert.equal(context.records.get("billingAccounts/u1").plan,"free");assert.equal((await webhook({...event,id:"evt_example3",livemode:true})).status,400);
});});


test("Business checkout preserves paid capacity and reconciles seats only from signed provider state",async()=>{
 const context=fixture();Object.assign(context.price,{id:"price_business_m",unit_amount:2499});
 await server(context.service,async base=>{
  const headers={Authorization:`Bearer ${"a".repeat(40)}`,"Content-Type":"application/json",Origin:context.config.origin};
  const request=seats=>fetch(base+"/api/billing/checkout",{method:"POST",headers,body:JSON.stringify({plan:"business",cycle:"monthly",seats,requestId:randomUUID()})});
  assert.equal((await request(0)).status,400);
  assert.equal((await request(2.5)).status,400);
  assert.equal((await request(3)).status,200);
  assert.equal(context.lastCheckout.line_items[0].quantity,3);
  assert.equal((await request(4)).status,409);
  context.subscription.items.data[0].quantity=3;context.activate();
  const event={id:"evt_businessseats",type:"customer.subscription.updated",livemode:false,data:{object:context.subscription}},payload=JSON.stringify(event);
  const signature=context.stripe.webhooks.generateTestHeaderString({payload,secret:context.config.webhookSecret});
  assert.equal((await fetch(base+"/api/billing/webhook",{method:"POST",headers:{"stripe-signature":signature},body:payload})).status,200);
  assert.equal(context.records.get("billingAccounts/u1").plan,"business");
  assert.equal(context.records.get("billingAccounts/u1").seats,3);
 });
});

test("Business team discount is server-selected and refuses missing or mismatched coupons",async()=>{
 const context=fixture();Object.assign(context.price,{id:"price_business_m",unit_amount:2499});
 let coupon={id:"team10",valid:true,percent_off:10,amount_off:null,duration:"forever"};
 context.stripe.coupons.retrieve=async()=>coupon;
 await server(context.service,async base=>{
  const headers={Authorization:`Bearer ${"a".repeat(40)}`,"Content-Type":"application/json",Origin:context.config.origin};
  const request=seats=>fetch(base+"/api/billing/checkout",{method:"POST",headers,body:JSON.stringify({plan:"business",cycle:"monthly",seats,requestId:randomUUID(),discountPercent:99})});
  assert.equal((await request(1)).status,400);
  assert.equal((await request(100)).status,400);
  assert.equal((await request(11)).status,503);
  assert.equal(context.creates,0);
  context.config.teamCoupon="team10";coupon={...coupon,percent_off:9};
  assert.equal((await request(11)).status,503);
  coupon={...coupon,percent_off:10};assert.equal((await request(11)).status,200);
  assert.deepEqual(context.lastCheckout.discounts,[{coupon:"team10"}]);
  assert.equal(context.lastCheckout.line_items[0].quantity,11);
  assert.equal(context.lastCheckout.metadata.teamDiscountPercent,"10");
 });
});


test("checkout readiness includes the promised renewal reminder service",()=>{
 const env={STRIPE_SECRET_KEY:"sk_test_mock",STRIPE_WEBHOOK_SECRET:"whsec_mock",STRIPE_CURRENCY:"usd",FIREBASE_PROJECT_ID:"test",FIREBASE_WEB_API_KEY:"test",GOOGLE_APPLICATION_CREDENTIALS:"local-test-only",PUBLIC_APP_URL:"https://example.test",STRIPE_PRICE_PREMIUM_MONTHLY:"p1",STRIPE_PRICE_PREMIUM_ANNUAL:"p2",STRIPE_PRICE_BUSINESS_MONTHLY:"p3",STRIPE_PRICE_BUSINESS_ANNUAL:"p4",STRIPE_BUSINESS_TEAM_COUPON:"c1",BILLING_FEATURES_READY:"true"};
 assert.deepEqual(billingConfig(env).missing,["RENEWAL_REMINDERS_READY"]);
 assert.equal(billingConfig({...env,RENEWAL_REMINDERS_READY:"true"}).ready,true);
});
