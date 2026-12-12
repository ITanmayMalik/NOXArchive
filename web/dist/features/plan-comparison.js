import {PLANS} from "./plans.js";
import {planFeatures,featureStatus} from "./plan-features.js";
import {esc} from "../store.js";

/** Compares every capability and limit using the same data as the tier cards. @returns {string} Accessible comparison table. */
export function planComparison(){
 const plans=[PLANS.free,PLANS.premium,PLANS.business,PLANS.solo],features=plans.map(planFeatures);
 return `<section class="plan-comparison" aria-labelledby="plan-comparison-title"><header><h2 id="plan-comparison-title">Compare the details</h2><p>A check means included. An X means unavailable on that plan.</p></header><div class="plan-comparison-scroll" role="region" aria-label="Plan feature comparison" tabindex="0"><table><caption class="sr-only">NOX Archive account plan features and limits</caption><thead><tr><th scope="col">Feature</th>${plans.map(plan=>`<th scope="col">${esc(plan.name)}</th>`).join("")}</tr></thead><tbody>${features[0].map((feature,index)=>`<tr><th scope="row">${esc(feature.name)}</th>${plans.map((plan,column)=>{const value=features[column][index],label=index<3?index===0?plan.projects??"Unlimited":index===1?plan.perSeat?"2–99 paid seats":plan.members:`${plan.noteBytes/1_000_000} MB`:value.included?"Included":"Not included";return `<td><span class="plan-comparison-status ${value.included?"":"plan-feature-unavailable"}">${featureStatus(value.included,index<3)}<span>${esc(label)}</span></span></td>`;}).join("")}</tr>`).join("")}</tbody></table></div><p class="comparison-footnote">Owned and joined projects count toward your project limit. Free can join project chats but cannot send invitations, use DMs or access the vault. Business members require paid seats. Note limits are per note or import; vault imports have separate safety limits.</p></section>`;
}
