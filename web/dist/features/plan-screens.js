import {planFeatureList,planStorageLabel} from "./plan-features.js";
import {enterpriseContact} from "./enterprise-contact.js";
import {bindSeatControls} from "./seat-controls.js";
import {planComparison} from "./plan-comparison.js";
import {planOffer} from "./plan-offer.js";
import {planFaq} from "./legal/plan-faq.js";
import {esc} from "../store.js";
import {icon} from "../icons.js";
import {planReview} from "./plan-review.js";
import {PLANS,currentPlan,workspaceStorageBytes,accountProjectCount} from "./plans.js";
import {signedInAccount} from "./cloud/account-session.js";
import {syncLabel} from "./cloud/auth-view.js";
import {guestChatView} from "./guest-chat-view.js";
let annual=false;

/** Presents a real feature gate without pretending an account or checkout has been created. @param {string} feature Gated feature label. @returns {string} Upgrade explanation. */
export function planGate(feature){return guestChatView(feature);}

/** Renders the active plan and actual pooled workspace usage in Account settings. @param {object} state Workspace. @returns {string} Account plan summary. */
export function accountPlanSummary(state){const plan=currentPlan(),bytes=workspaceStorageBytes(state),capLabel=planStorageLabel(plan),unit=plan.storageBytes>=1_000_000_000?1_000_000_000:1_000_000,unitName=unit===1_000_000_000?"GB":"MB",used=bytes>0&&bytes/unit<0.05?`${Math.max(1,Math.round(bytes/1000))} KB`:`${(bytes/unit).toFixed(1)} ${unitName}`;return `<section class="account-panel" id="account-panel-plan" role="tabpanel" aria-labelledby="account-tab-plan"><header class="account-panel-heading"><h3>Your access</h3><p>${signedInAccount()?esc(plan.name):"Guest mode"} · <span data-account-sync-label>${esc(syncLabel())}</span></p></header><div class="plan-usage"><strong>${accountProjectCount(state)} / ${plan.projects??"Unlimited"} projects</strong><span>${used} of ${capLabel}</span><span>${plan.noteBytes/1_000_000} MB per note · ${plan.uploadBytes/1_000_000} MB per upload · up to ${plan.members} ${plan.members===1?"person":"people"} per project</span></div>${plan.projects!==null&&accountProjectCount(state)>plan.projects?'<p class="plan-quota-notice">Existing projects are preserved. Adding more requires upgrading from Free.</p>':""}<p>${signedInAccount()?plan.vault?"Account sync, chats, invitations, and the encrypted vault are enabled (vault access requires authenticator 2FA).":"Account sync, project chats, and project invitations are enabled. DMs, standalone group chats, and the encrypted vault require Premium or above.":"Guest mode stays on this browser with no chats, vault, or cloud sync."}</p><button class="button primary" data-action="view-plans">View plans</button><p class="muted">Paid checkout is still being configured. Reviewing a plan does not activate a subscription.</p></section>`;}

/** Renders compact plan comparisons and pricing cards without granting access. @param {object} state Workspace. @returns {string} Pricing screen. */
export function plansScreen(state){
  return `<section class="plans-page nox-pricing pricing-editorial"><header class="page-heading payment-hero"><h1>Plans &amp; pricing</h1><p>Start free. Find the right space for your projects and your team. All prices are in CAD.</p></header>
  <div class="pricing-controls"><div class="billing-floating-bar"><div class="plan-cycle" role="group" aria-label="Billing period"><button type="button" data-plan-cycle="monthly" aria-pressed="${!annual}">Monthly</button><button type="button" data-plan-cycle="annual" aria-pressed="${annual}">Annual <span class="plan-save-ribbon">SAVE MORE</span></button></div></div><p class="pricing-cycle-help" role="status">${annual?"One yearly payment. Monthly equivalent shown below.":"Monthly billing. Switch to annual to save."}</p></div>
  <div class="plan-grid">${[PLANS.guest,PLANS.free,PLANS.premium,PLANS.business,PLANS.solo].map(planCard).join("")}</div>
  ${enterpriseContact()}
  <p class="pricing-availability">${icon("info")}<span>Guest &amp; Free accounts are available now. Paid subscriptions and coming-soon items are not live yet.</span></p>
  ${planComparison()}
  ${planFaq()}</section>`;
}

/** Presents a tier card with one CAD price, dark-green CTA, and complete checklist. @param {object} plan Catalog plan. @returns {string} Plan card. */
function planCard(plan){
  const paid=plan.monthlyCents>0,premium=plan.id==="premium",name=plan.id==="business"?"Business":plan.name;
  const description=plan.tagline||"For larger organizations.";
  const cta=plan.id==="guest"?"Continue locally":paid?`Review ${name}`:signedInAccount()?"View Free details":"Create free account";
  return `<article class="plan-card ${premium?"plan-recommended":""}" data-plan-card="${plan.id}" aria-labelledby="plan-name-${plan.id}"><div class="plan-card-content"><header><div class="plan-title-line"><h2 id="plan-name-${plan.id}">${esc(name)}</h2>${premium?'<span class="plan-recommendation">Best for most teams</span>':""}</div><p>${esc(description)}</p></header>${planOffer(plan,annual)}<button type="button" class="button primary plan-review-button" ${plan.id==="guest"?'data-action="close-modal"':`data-plan-review="${plan.id}"`}>${cta}</button><div class="plan-feature-heading">Features &amp; limits</div>${planFeatureList(plan)}</div></article>`;
}
/** Binds billing display and preview-only review sheets. @param {Function} render Renders the current route. @param {Function} openDialog Opens an accessible review dialog. @returns {Function} Removes its handler. */
export function bindPlanScreens(render,openDialog){const offSeats=bindSeatControls();function click(event){const review=event.target.closest?.("[data-plan-review]");if(review){const plan=PLANS[review.dataset.planReview];if(plan&&plan.id!=="guest")openDialog(plan.id==="free"?"Create your free account":"Review your plan",planReview(plan,annual));return;}const button=event.target.closest?.("[data-plan-cycle]");if(!button)return;annual=button.dataset.planCycle==="annual";render();document.querySelector(`[data-plan-cycle="${annual?"annual":"monthly"}"]`)?.focus({preventScroll:true});}document.addEventListener("click",click);return ()=>{offSeats();document.removeEventListener("click",click);};}

