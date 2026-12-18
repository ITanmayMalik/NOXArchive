import {paidSeatCount,seatQuote} from "./dist/features/seat-pricing.js";
import {PLANS} from "./dist/features/plans.js";
import Stripe from "stripe";
import {billingConfig,expectedPrice,validateStripePrice} from "./billing-config.mjs";
import {createBillingFirebase} from "./billing-firebase.mjs";

/** Creates secure, configuration-gated Stripe handlers; dependencies are injectable for contract tests. @param {object} options Optional configuration and adapters. @returns {object} HTTP route handler and safe status. */
export function createBillingService({config=billingConfig(),stripe:providedStripe,firebase:providedFirebase}={}){
  let stripe=providedStripe,firebase=providedFirebase;const attempts=new Map();
  /** Initializes only when checkout is explicitly configured and fulfillment is enabled. */
  function ready(){if(!config.ready)throw Object.assign(Error("Stripe billing and account fulfillment are not configured."),{status:503});stripe ||= new Stripe(config.secret,{apiVersion:"2026-11-18.endive",maxNetworkRetries:2,timeout:15_000});firebase ||= createBillingFirebase(config);}
  /** Writes bounded, private JSON responses without leaking provider errors. @param {object} response HTTP response. @param {number} status Status code. @param {object} body Response JSON. */
  function json(response,status,body){response.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});response.end(JSON.stringify(body));}
  /** Reads raw bytes before webhook verification, with absolute time and size limits. @param {object} request HTTP request. @returns {Promise<Buffer>} Raw payload. */
  async function body(request){let size=0;const parts=[],timer=setTimeout(()=>request.destroy(),10_000);try{for await(const part of request){size+=part.length;if(size>262144)throw Object.assign(Error("Request too large."),{status:413});parts.push(part);}return Buffer.concat(parts);}finally{clearTimeout(timer);}}
  /** Resolves an authenticated account from a bearer token rather than a client-supplied UID. @param {object} request HTTP request. @returns {Promise<object>} Verified account. */
  async function account(request){const match=/^Bearer ([A-Za-z0-9._-]{20,16000})$/.exec(request.headers.authorization||"");if(!match)throw Object.assign(Error("Sign in with a verified NOX Archive account."),{status:401});if(request.headers.origin&&request.headers.origin!==config.origin)throw Object.assign(Error("Origin not allowed."),{status:403});try{return await firebase.verify(match[1]);}catch{throw Object.assign(Error("A verified current account sign-in is required."),{status:401});}}
  /** Reuses the server-owned Stripe customer identity with provider idempotency. @param {object} user Verified identity. @returns {Promise<string>} Customer ID. */
  async function customer(user){const path=`billingCustomers/${user.uid}`,record=await firebase.read(path);if(record?.customerId)return record.customerId;const result=await stripe.customers.create({email:user.email,metadata:{bulletinUid:user.uid}},{idempotencyKey:`bulletin-customer-${config.project}-${user.uid}`});return firebase.transaction([path],([existing])=>({writes:existing?[]:[{path,value:{customerId:result.id,uid:user.uid}}],value:existing?.customerId||result.id}));}
  /** Limits repeated session creation independently of provider idempotency. @param {string} uid Verified user ID. */
  function rateLimit(uid){const now=Date.now();for(const [id,value]of attempts)if(value.since<now-900000)attempts.delete(id);const value=attempts.get(uid)||{since:now,count:0};if(value.count>=8||attempts.size>=2000&&!attempts.has(uid))throw Object.assign(Error("Too many checkout attempts. Try again later."),{status:429});value.count++;attempts.set(uid,value);}
  /** Creates only the server-selected subscription and refuses duplicate active/open subscriptions. @param {object} user Verified user. @param {object} data Plan choice and UUID operation. @returns {Promise<object>} Stripe-hosted URL. */
  async function checkout(user,data){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.requestId||""))throw Object.assign(Error("A checkout request ID is required."),{status:400});
    let expected,quantity;try{expected=expectedPrice(config,data.plan,data.cycle);quantity=paidSeatCount(PLANS[data.plan],data.seats);}catch(error){throw Object.assign(error,{status:400});}
    rateLimit(user.uid);const stripePrice=await stripe.prices.retrieve(expected.id);validateStripePrice(stripePrice,expected);
    const quote=seatQuote(PLANS[data.plan],data.cycle==="annual",quantity);
    if(quote.discountPercent){
      if(!config.teamCoupon)throw Error("Business team discount is not configured.");
      const coupon=await stripe.coupons.retrieve(config.teamCoupon),product=typeof stripePrice.product==="string"?stripePrice.product:stripePrice.product?.id;
      if(!coupon.valid||coupon.percent_off!==10||coupon.amount_off!=null||coupon.duration!=="forever"||coupon.applies_to?.products&&!coupon.applies_to.products.includes(product))throw Error("Business team discount does not match the published offer.");
    }
    const customerId=await customer(user),lockPath=`billingCheckoutLocks/${user.uid}`;
    await firebase.transaction([lockPath],([lock])=>{if(lock?.until>Date.now()&&lock.requestId!==data.requestId)throw Object.assign(Error("A checkout is already being prepared."),{status:409});return {writes:[{path:lockPath,value:{requestId:data.requestId,until:Date.now()+60000}}]};});
    try{
      const subscriptions=await stripe.subscriptions.list({customer:customerId,status:"all",limit:100});if(subscriptions.data.some(item=>["active","trialing","past_due","unpaid"].includes(item.status)))throw Object.assign(Error("Manage your existing subscription instead of starting another."),{status:409});
      const open=await stripe.checkout.sessions.list({customer:customerId,status:"open",limit:10});if(open.data.length){const same=open.data.find(item=>item.metadata?.bulletinUid===user.uid&&item.metadata?.plan===data.plan&&item.metadata?.cycle===data.cycle&&Number(item.metadata?.seats??1)===quantity&&Number(item.metadata?.teamDiscountPercent??0)===quote.discountPercent);if(same)return {url:same.url};throw Object.assign(Error("Finish or expire your existing checkout before changing plans."),{status:409});}
      const session=await stripe.checkout.sessions.create({mode:"subscription",customer:customerId,client_reference_id:user.uid,line_items:[{price:expected.id,quantity}],...(quote.discountPercent?{discounts:[{coupon:config.teamCoupon}]}:{}),metadata:{bulletinUid:user.uid,plan:data.plan,cycle:data.cycle,seats:String(quantity),teamDiscountPercent:String(quote.discountPercent)},subscription_data:{metadata:{bulletinUid:user.uid}},success_url:`${config.origin}/?billing=success#plans`,cancel_url:`${config.origin}/?billing=cancelled#plans`},{idempotencyKey:`bulletin-checkout-${user.uid}-${data.requestId}`});
      const url=new URL(session.url);if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("Invalid checkout response.");return {url:session.url};
    }finally{await firebase.transaction([lockPath],([lock])=>({writes:lock?.requestId===data.requestId?[{path:lockPath,value:{requestId:data.requestId,until:0}}]:[]})).catch(()=>{});}
  }
  /** Reconciles an event against current Stripe subscription state before atomically storing access. @param {object} event Verified Stripe event. @returns {Promise<void>} Durable reconciliation. */
  async function reconcile(event){
    if(!/^evt_[A-Za-z0-9]+$/.test(event.id))throw Error("Invalid event identity.");
    const eventPath=`billingEvents/${event.id}`;if(await firebase.read(eventPath))return;
    const object=event.data.object,subscriptionId=object.object==="subscription"?object.id:object.subscription||object.parent?.subscription_details?.subscription;if(!subscriptionId)return;
    const source=await stripe.subscriptions.retrieve(typeof subscriptionId==="string"?subscriptionId:subscriptionId.id),uid=source.metadata?.bulletinUid;
    if(!uid||!/^[A-Za-z0-9_-]{1,128}$/.test(uid))return;
    const customerId=typeof source.customer==="string"?source.customer:source.customer.id,owner=await firebase.read(`billingCustomers/${uid}`);if(owner?.customerId!==customerId)throw Error("Subscription owner mismatch.");
    const all=await stripe.subscriptions.list({customer:customerId,status:"all",limit:100}),active=all.data.filter(item=>["active","trialing"].includes(item.status));if(active.length>1)throw Error("Duplicate active subscriptions need reconciliation.");
    const current=active[0]||source;let plan="free",seats=0;
    if(active.length){const item=current.items.data[0];if(current.items.data.length!==1)throw Error("Unexpected subscription quantity.");let found=false;for(const tier of ["premium","business","solo"])for(const cycle of ["monthly","annual"]){if(!config.prices?.[tier]?.[cycle])continue;const expected=expectedPrice(config,tier,cycle);if(item.price.id===expected.id){validateStripePrice(item.price,expected);seats=paidSeatCount(PLANS[tier],item.quantity);plan=tier;found=true;}}if(!found)throw Error("Unknown subscription price.");}
    const accountPath=`billingAccounts/${uid}`;
    await firebase.transaction([eventPath,accountPath],([processed])=>processed?{writes:[]}:{writes:[{path:accountPath,value:{uid,plan,seats,subscriptionId:current.id,status:current.status,customerId,updatedAt:Date.now(),eventId:event.id}},{path:`contextMessagingAccess/${uid}`,value:{directMessages:["premium","business","solo"].includes(plan)}},{path:eventPath,value:{uid,processedAt:Date.now()}}]});
  }
  /** Handles billing routes while returning false for unrelated application assets. @param {object} request HTTP request. @param {object} response HTTP response. @param {URL} url Parsed URL. @returns {Promise<boolean>} Whether this handler owned the route. */
  async function handle(request,response,url){
    if(!url.pathname.startsWith("/api/billing/"))return false;
    if(url.pathname==="/api/billing/status"&&request.method==="GET"){json(response,200,{provider:"stripe",configured:config.ready,accountRequired:true,missing:config.missing});return true;}
    if(request.method!=="POST"||!["/api/billing/checkout","/api/billing/portal","/api/billing/webhook"].includes(url.pathname)){json(response,405,{error:"Method or route not allowed."});return true;}
    try{
      ready();
      if(url.pathname.endsWith("/webhook")){const raw=await body(request);let event;try{event=stripe.webhooks.constructEvent(raw,request.headers["stripe-signature"],config.webhookSecret);}catch{throw Object.assign(Error("Invalid webhook signature."),{status:400});}if(Boolean(event.livemode)!==/_live_/.test(config.secret))throw Object.assign(Error("Webhook mode mismatch."),{status:400});if(["checkout.session.completed","customer.subscription.created","customer.subscription.updated","customer.subscription.deleted","invoice.paid","invoice.payment_failed"].includes(event.type))await reconcile(event);json(response,200,{received:true});return true;}
      const user=await account(request);
      if(url.pathname.endsWith("/portal")){const record=await firebase.read(`billingCustomers/${user.uid}`);if(!record?.customerId)throw Object.assign(Error("No billing account exists."),{status:404});const session=await stripe.billingPortal.sessions.create({customer:record.customerId,return_url:`${config.origin}/#plans`});json(response,200,{url:session.url});return true;}
      let data;try{data=JSON.parse((await body(request)).toString("utf8"));if(!data||typeof data!=="object"||Array.isArray(data))throw Error();}catch{throw Object.assign(Error("Invalid billing request."),{status:400});}json(response,200,await checkout(user,data));
    }catch(error){json(response,error.status||503,{error:error.status?error.message:"Billing could not be completed. No account access was granted; retry later."});}
    return true;
  }
  return {handle};
}
