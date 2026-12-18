import {icon} from "../icons.js";
import {esc} from "../store.js";

/** Formats pooled or device storage label without ever promising unlimited storage. @param {object} plan Catalog plan. @returns {string} Storage summary. */
export function planStorageLabel(plan){
  if(plan.id==="guest")return "browser storage only";
  const mb=plan.storageBytes/1_000_000;
  return mb>=1000?`${mb/1000} GB pooled storage`:`${mb} MB pooled storage`;
}

/** Lists identical feature rows for every plan using its own capabilities and limits. @param {object} plan Published account plan. @returns {Array<object>} Comparable included and unavailable features. */
export function planFeatures(plan){
  const peopleLabel=plan.id==="guest"
    ?"This device only (1 person)"
    :plan.perSeat
      ?`Up to ${plan.members} people per project · 2–99 paid seats (10% off at 11+)`
      :plan.id==="solo"
        ?`Up to ${plan.members} people per project · individual account (no owner seats)`
        :`Up to ${plan.members} people per project`;
  const vaultLabel=!plan.vault
    ?"Encrypted vault with account 2FA"
    :plan.id==="business"
      ?`Shared encrypted vault with 2FA · ${plan.vaultKeys} keys/project (contact for more)`
      :plan.vaultKeys>=50
        ?`Encrypted vault with 2FA · ${plan.vaultKeys} keys/project (contact for more)`
        :`Encrypted vault with 2FA · ${plan.vaultKeys} keys/project total`;
  return [
    {name:"Projects",label:plan.id==="guest"?"Unlimited local projects (this browser/device only)":plan.projects===null?"Unlimited projects":`${plan.projects} projects total (owned & joined)`,included:true},
    {name:"People",label:peopleLabel,included:true},
    {name:"Notes & storage",label:`${plan.noteBytes/1_000_000} MB/note · ${plan.uploadBytes/1_000_000} MB/upload · ${planStorageLabel(plan)}`,included:true},
    {name:"Core tools",label:"Documents, tasks, sprints, sheets, board & calendar",included:true},
    {name:"Project chats",label:plan.id==="free"?"Project chats only":"Project chats",included:!!plan.chats},
    {name:"Direct messages",label:"Direct messages",included:!!plan.directMessages},
    {name:"Send invitations",label:"Send project invitations",included:!!plan.invitations},
    {name:"Standalone group chats",label:"Standalone group chats",included:!!plan.standaloneGroups},
    {name:"Encrypted vault",label:vaultLabel,included:!!plan.vault},
    {name:"Automations & reports",label:"Automations (coming soon) & advanced reports",included:!!plan.automations},
    {name:"Business controls",label:plan.businessControls?"Owner seats, custom roles, client guests, audit log & enforced 2FA (coming soon)":"Owner seats, custom roles, client guests, audit log & enforced 2FA",included:!!plan.businessControls},
    {name:"Sync & backup",label:plan.sync?"Web & Android sync & cloud backup":"Web & Android sync · No backup (cleared with browser storage)",included:!!plan.sync},
  ];
}

/** Supplies both a visible symbol and spoken status; color is supplementary. @param {boolean} included Feature eligibility. @param {boolean} announce Whether to add a spoken prefix when visible text does not supply status. @returns {string} Decorative icon and accessible status. */
export function featureStatus(included,announce=true){return `${icon(included?"check":"close")}${announce?`<span class="sr-only">${included?"Included":"Not included"}: </span>`:""}`;}

/** Renders the same full 12-item checklist for each tier without hiding missing features. @param {object} plan Catalog plan. @returns {string} Comparable feature list. */
export function planFeatureList(plan){return `<ul class="plan-feature-list">${planFeatures(plan).map(feature=>`<li class="${feature.included?"plan-feature-included":"plan-feature-unavailable"}" data-feature="${esc(feature.name)}" data-included="${feature.included}">${featureStatus(feature.included)}<span>${esc(feature.label)}</span></li>`).join("")}</ul>`;}
