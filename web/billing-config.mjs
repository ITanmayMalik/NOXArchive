import {PLANS,annualCents} from "./dist/features/plans.js";

/** Loads billing settings exclusively from the server environment. @param {object} env Environment. @returns {object} Configuration with safe readiness metadata. */
export function billingConfig(env=process.env){
  const prices={premium:{monthly:env.STRIPE_PRICE_PREMIUM_MONTHLY,annual:env.STRIPE_PRICE_PREMIUM_ANNUAL},business:{monthly:env.STRIPE_PRICE_BUSINESS_MONTHLY,annual:env.STRIPE_PRICE_BUSINESS_ANNUAL},solo:{monthly:env.STRIPE_PRICE_SOLO_MONTHLY,annual:env.STRIPE_PRICE_SOLO_ANNUAL}};
  const required=["STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","STRIPE_CURRENCY","FIREBASE_PROJECT_ID","FIREBASE_WEB_API_KEY","GOOGLE_APPLICATION_CREDENTIALS","PUBLIC_APP_URL","STRIPE_PRICE_PREMIUM_MONTHLY","STRIPE_PRICE_PREMIUM_ANNUAL","STRIPE_PRICE_BUSINESS_MONTHLY","STRIPE_PRICE_BUSINESS_ANNUAL","STRIPE_BUSINESS_TEAM_COUPON"],missing=required.filter(key=>!env[key]);
  if(env.STRIPE_CURRENCY&&!["usd","cad","aud","nzd","sgd","hkd"].includes(env.STRIPE_CURRENCY.toLowerCase()))missing.push("STRIPE_CURRENCY");
  let origin="";try{const url=new URL(env.PUBLIC_APP_URL);if(url.username||url.password||url.pathname!=="/"||url.search||url.hash||!(url.protocol==="https:"||url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname)))throw Error();origin=url.origin;}catch{if(!missing.includes("PUBLIC_APP_URL"))missing.push("PUBLIC_APP_URL");}
  if(env.BILLING_FEATURES_READY!=="true")missing.push("BILLING_FEATURES_READY");
  if(env.RENEWAL_REMINDERS_READY!=="true")missing.push("RENEWAL_REMINDERS_READY");
  return {secret:env.STRIPE_SECRET_KEY,webhookSecret:env.STRIPE_WEBHOOK_SECRET,currency:env.STRIPE_CURRENCY?.toLowerCase(),project:env.FIREBASE_PROJECT_ID,apiKey:env.FIREBASE_WEB_API_KEY,credentials:env.GOOGLE_APPLICATION_CREDENTIALS,origin,prices,teamCoupon:env.STRIPE_BUSINESS_TEAM_COUPON,missing,ready:missing.length===0};
}

/** Resolves only server-owned paid products and exact invoice amounts. @param {object} config Billing config. @param {string} tier Premium or business. @param {string} cycle Monthly or annual. @returns {object} Expected Stripe price and amount. */
export function expectedPrice(config,tier,cycle){if(!["premium","business","solo"].includes(tier)||!["monthly","annual"].includes(cycle))throw Error("Choose a supported paid plan and billing period.");const id=config.prices?.[tier]?.[cycle];if(!id)throw Error(`Paid checkout for ${tier} (${cycle}) is not configured.`);const plan=PLANS[tier];return {id,amount:cycle==="annual"?annualCents(plan):plan.monthlyCents,interval:cycle==="annual"?"year":"month",currency:config.currency};}

/** Rejects misconfigured or client-manipulated Stripe catalog pricing. @param {object} actual Stripe Price. @param {object} expected Expected invoice. */
export function validateStripePrice(actual,expected){if(actual.id!==expected.id||!actual.active||actual.type!=="recurring"||actual.unit_amount!==expected.amount||actual.currency!==expected.currency||actual.recurring?.interval!==expected.interval||actual.recurring?.interval_count!==1)throw Error("Stripe catalog does not match the configured NOX Archive plan.");}
