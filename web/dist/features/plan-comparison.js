import {PLANS} from "./plans.js";
import {planFeatures,planStorageLabel,featureStatus} from "./plan-features.js";
import {esc} from "../store.js";

function cellText(plan,index,value){
 if(index===0)return plan.id==="guest"?"1 local project":plan.projects===null?"Unlimited":`${plan.projects} total`;
 if(index===1)return plan.id==="guest"?"1 (this device)":plan.perSeat?`Up to ${plan.members} / project · 2–99 seats`:plan.id==="solo"?`Up to ${plan.members} / project (own account)`:`Up to ${plan.members} / project`;
 if(index===2)return `${plan.noteBytes/1_000_000} MB note · ${plan.uploadBytes/1_000_000} MB upload · ${planStorageLabel(plan)}`;
 if(index===4)return plan.id==="free"?"Project chats only":value.included?"Included":"Not included";
 if(index===8)return !value.included?"Not included":plan.id==="business"?`${plan.vaultKeys} keys / project (shared)`:`${plan.vaultKeys} keys / project`;
 if(index===9)return value.included?"Reports live · Automations soon":"Not included";
 if(index===10)return value.included?"Included (coming soon)":"Not included";
 if(index===11)return value.included?"Included":"No sync or backup";
 return value.included?"Included":"Not included";
}

/** Compares every capability and limit using the same data as the tier cards. @returns {string} Accessible comparison table. */
export function planComparison(){
 const plans=[PLANS.guest,PLANS.free,PLANS.premium,PLANS.business,PLANS.solo],features=plans.map(planFeatures);
 return `<section class="plan-comparison" aria-labelledby="plan-comparison-title"><header><h2 id="plan-comparison-title">Compare the details</h2><p>A check means included. An X means unavailable on that plan.</p></header><div class="plan-comparison-scroll" role="region" aria-label="Plan feature comparison" tabindex="0"><table class="plan-comparison-table-five"><caption class="sr-only">NOX Archive plan features and limits</caption><thead><tr><th scope="col">Feature</th>${plans.map(plan=>`<th scope="col">${esc(plan.name)}</th>`).join("")}</tr></thead><tbody>${features[0].map((feature,index)=>`<tr><th scope="row">${esc(feature.name)}</th>${plans.map((plan,column)=>{const value=features[column][index],label=cellText(plan,index,value);return `<td><span class="plan-comparison-status ${value.included?"":"plan-feature-unavailable"}">${featureStatus(value.included,index<3)}<span>${esc(label)}</span></span></td>`;}).join("")}</tr>`).join("")}</tbody></table></div><p class="comparison-footnote">Owned and joined projects count toward Free’s 5-project limit. Storage and vault key caps are pooled per workspace/project (never per member). Upgrading keeps your existing projects and chat history in the same account. Items marked coming soon are not yet live.</p></section>`;
}
