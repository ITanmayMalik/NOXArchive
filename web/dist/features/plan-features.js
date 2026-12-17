import {icon} from "../icons.js";
import {esc} from "../store.js";

/** Lists identical feature rows for every plan using its own capabilities and limits. @param {object} plan Published account plan. @returns {Array<object>} Comparable included and unavailable features. */
export function planFeatures(plan){return [
 {name:"Projects",label:plan.projects===null?"Unlimited projects":`${plan.projects} projects total · owned & joined`,included:true},
 {name:"People",label:plan.id==="solo"?"One account · unlimited people per project":plan.perSeat?"2 to 99 paid seats · 10% off at 11+":plan.members===null?"Unlimited people per project":plan.members===1?"One person":`Up to ${plan.members} people per project`,included:true},
 {name:"Notes & uploads",label:`${plan.noteBytes/1_000_000} MB per note · ${plan.uploadBytes/1_000_000} MB per upload · ${plan.storageBytes===null?"no storage cap":plan.storageBytes>=1e9?`${plan.storageBytes/1e9} GB storage`:`${plan.storageBytes/1e6} MB storage`}`,included:true},
 {name:"Documents & tasks",label:"Documents, tasks & sprints",included:true},
 {name:"Project chats",label:"Project chats",included:plan.chats},
 {name:"Direct messages",label:"Direct messages",included:plan.directMessages},
 {name:"Send invitations",label:"Send project invitations",included:plan.invitations},
 {name:"Standalone group chats",label:"Standalone group chats",included:plan.standaloneGroups},
 {name:"Encrypted vault",label:"Encrypted vault with account 2FA",included:plan.vault},
 {name:"Cross-device sync",label:"Web & Android sync",included:plan.sync},
];}

/** Supplies both a visible symbol and spoken status; color is supplementary. @param {boolean} included Feature eligibility. @param {boolean} announce Whether to add a spoken prefix when visible text does not supply status. @returns {string} Decorative icon and accessible status. */
export function featureStatus(included,announce=true){return `${icon(included?"check":"close")}${announce?`<span class="sr-only">${included?"Included":"Not included"}: </span>`:""}`;}

/** Renders the same compact checklist for each tier without hiding missing features. @param {object} plan Catalog plan. @returns {string} Comparable feature list. */
export function planFeatureList(plan){return `<ul class="plan-feature-list">${planFeatures(plan).map(feature=>`<li class="${feature.included?"plan-feature-included":"plan-feature-unavailable"}" data-feature="${esc(feature.name)}" data-included="${feature.included}">${featureStatus(feature.included)}<span>${esc(feature.label)}</span></li>`).join("")}</ul>`;}
