import {accountPlan} from "./cloud/account-session.js";
const MB=1_000_000,GB=1_000*MB;
export const PLANS=Object.freeze({
  guest:Object.freeze({id:"guest",name:"Guest",tagline:"No account, this device only",projects:null,members:1,noteBytes:MB,importBytes:MB,uploadBytes:10*MB,storageBytes:50*MB,storageScope:"device",monthlyCents:0,annualDiscount:0,chats:false,directMessages:false,invitations:false,standaloneGroups:false,vault:false,vaultKeys:0,automations:false,advancedReports:false,businessControls:false,sync:false,backup:false,noteScope:"per-note"}),
  free:Object.freeze({id:"free",name:"Free",tagline:"Free forever · No card needed",projects:5,members:5,noteBytes:MB,importBytes:MB,uploadBytes:10*MB,storageBytes:200*MB,storageScope:"pooled",monthlyCents:0,annualDiscount:0,chats:true,directMessages:false,invitations:true,standaloneGroups:false,vault:false,vaultKeys:0,automations:false,advancedReports:false,businessControls:false,sync:true,backup:true,noteScope:"per-note"}),
  premium:paidPlan({id:"premium",name:"Premium",tagline:"For growing teams.",projects:null,members:15,noteBytes:4*MB,importBytes:4*MB,uploadBytes:25*MB,storageBytes:2*GB,storageScope:"pooled",standardMonthlyCents:999,monthlyCents:999,annualPriceCents:10499,launchDiscount:0,annualDiscount:12.4,chats:true,vault:true,vaultKeys:10,automations:true,advancedReports:true,businessControls:false,sync:true,backup:true,noteScope:"per-note"}),
  business:paidPlan({id:"business",name:"Business",tagline:"For business owners buying seats for their team.",perSeat:true,projects:null,members:50,noteBytes:8*MB,importBytes:8*MB,uploadBytes:50*MB,storageBytes:10*GB,storageScope:"pooled",standardMonthlyCents:2499,monthlyCents:2499,annualPriceCents:27499,launchDiscount:0,annualDiscount:8.3,chats:true,vault:true,vaultKeys:50,automations:true,advancedReports:true,businessControls:true,sync:true,backup:true,noteScope:"per-note"}),
  solo:paidPlan({id:"solo",name:"Unlimited Solo",tagline:"Business limits on one individual account.",projects:null,members:50,noteBytes:8*MB,importBytes:8*MB,uploadBytes:50*MB,storageBytes:5*GB,storageScope:"pooled",standardMonthlyCents:2999,monthlyCents:2999,annualPriceCents:29999,launchDiscount:0,annualDiscount:16.6,chats:true,vault:true,vaultKeys:50,automations:true,advancedReports:true,businessControls:false,sync:true,backup:true,noteScope:"per-note"})
});
const encoder=new TextEncoder();

/** Preserves published invoice amounts for every visitor. @param {object} policy Standard rate, offer and feature policy. @returns {object} Immutable paid plan. */
function paidPlan(policy){return Object.freeze({directMessages:true,invitations:true,standaloneGroups:true,...policy,monthlyCents:policy.monthlyCents??Math.round(policy.standardMonthlyCents*(100-policy.launchDiscount)/100)});}

/** Returns access from the verified in-memory account and server-provided entitlement. @returns {object} Effective plan policy. */
export function currentPlan(){return PLANS[accountPlan()]||PLANS.guest;}

/** Returns the published annual invoice, falling back to a calculated annual rate. @param {object} plan Plan policy. @returns {number} Annual cents. */
export function annualCents(plan){return plan.annualPriceCents??Math.round(plan.monthlyCents*12*(100-plan.annualDiscount)/100);}

/** Calculates the new standard invoice for the same billing period, never a historical sale price. @param {object} plan Plan policy. @param {boolean} annual Whether billing is annual. @returns {number} Standard invoice in cents. */
export function standardCents(plan,annual=false){const monthly=plan.standardMonthlyCents??plan.monthlyCents;return annual?Math.round(monthly*12*(100-plan.annualDiscount)/100):monthly;}

/** Formats the published Canadian-dollar price before taxes. @param {number} cents Amount. @returns {string} Dollar label. */
export function price(cents){return `CA$${(cents/100).toFixed(2)}`;}

/** Counts canonical UTF-8 content once, including rich formatting and comment threads. @param {object} note Note record. @returns {number} Note size in bytes. */
export function noteBytes(note){return encoder.encode(String(note.html||note.body||"")).byteLength+(note.comments?.length?encoder.encode(JSON.stringify(note.comments)).byteLength:0);}

/** Counts pooled workspace storage across all notes, versions, comments, and sheets (never multiplied per member). @param {object} state Workspace. @returns {number} Total bytes. */
export function workspaceStorageBytes(state){return (state?.notes||[]).reduce((sum,note)=>{const text=Math.max(encoder.encode(String(note?.html||"")).byteLength,encoder.encode(String(note?.body||"")).byteLength);const history=note?.versions?.length?encoder.encode(JSON.stringify(note.versions)).byteLength:0;const comments=note?.comments?.length?encoder.encode(JSON.stringify(note.comments)).byteLength:0;const rows=note?.rows?encoder.encode(JSON.stringify(note.rows)).byteLength:0;const sheet=note?.sheet?encoder.encode(JSON.stringify(note.sheet)).byteLength:0;return sum+text+history+comments+rows+sheet;},0);}

/** Counts occupied and reserved seats, including the owner and pending invitations. @param {object} project Project record. @returns {number} Seat usage. */
export function projectSeats(project){return new Set([project.owner||"You",...(project.members||[])]).size+new Set((project.pendingInvites||[]).filter(invite=>invite.status==="pending").map(invite=>String(invite.email).toLowerCase())).size;}

/** Restricts a new project while retaining any existing projects above a newly introduced quota. @param {object} state Workspace. @param {object} plan Plan policy. */
export function assertProjectCapacity(state,plan=currentPlan()){if(plan.projects!==null&&accountProjectCount(state)>=plan.projects)throw Error(`${plan.name} allows ${plan.projects} ${plan.projects===1?"project":"projects"}. Owned and joined projects share this limit. Your existing data is kept. View plans to add more.`);}

/** Validates new member/invitation seats with no accidental owner exclusion. @param {number} count Occupied plus reserved seats. @param {object} plan Plan policy. */
export function assertSeatCapacity(count,plan=currentPlan()){if(plan.members!==null&&count>plan.members)throw Error(`${plan.name} allows ${plan.members} ${plan.members===1?"person":"people"} per project, including the owner and pending invitations.`);}

/** Validates changed note capacity, permitting unchanged or reduced legacy content. @param {object} previous Previously saved note. @param {object} next Candidate note. @param {object} plan Plan policy. */
export function assertNoteCapacity(previous,next,plan=currentPlan()){const size=noteBytes(next);if(size>plan.noteBytes&&size>noteBytes(previous||{}))throw Error(`${plan.name} allows ${plan.noteBytes/MB} MB per note, including formatting and comments. Your saved note is unchanged. Shorten this draft or view plans.`);}

/** Enforces pooled workspace storage (never multiplied by member/seat count), while preserving grandfathered content unless growing. @param {object} before Prior state. @param {object} next Candidate state. @param {object} plan Plan policy. */
export function assertStorageCapacity(before,next,plan=currentPlan()){const nextBytes=workspaceStorageBytes(next),beforeBytes=workspaceStorageBytes(before),limit=plan.storageBytes;if(limit!==null&&limit!==undefined&&nextBytes>limit&&nextBytes>beforeBytes){const label=limit>=GB?`${limit/GB} GB`:`${limit/MB} MB`;throw Error(`${plan.name} allows ${label} pooled workspace storage across all projects. Delete old files or view plans to upgrade.`);}}

/** Enforces per-project encrypted vault key limits across all environments combined. @param {number} currentCount Current key count. @param {number} nextCount Proposed key count. @param {object} plan Plan policy. */
export function assertVaultKeyCapacity(currentCount,nextCount,plan=currentPlan()){if(!plan.vault||!(plan.vaultKeys>0))throw Error("Encrypted vault requires Premium, Business, or Unlimited Solo with account 2FA.");if(nextCount>plan.vaultKeys&&nextCount>currentCount){if(plan.id==="premium")throw Error("Premium allows up to 10 encrypted vault keys per project across all environments. Remove an old key or upgrade to Business or Unlimited Solo for up to 50.");throw Error(`${plan.name} allows up to ${plan.vaultKeys} encrypted vault keys per project across all environments. Contact us to request higher limits.`);}}

/** Guards atomic changes without deleting records on downgrade or quota introduction. @param {object} before Saved workspace. @param {object} next Candidate workspace. @param {object} plan Plan policy. */
export function assertPlanTransition(before,next,plan=currentPlan()){
  const count=items=>accountProjectCount({projects:items});if(plan.projects!==null&&count(next.projects)>plan.projects&&count(next.projects)>count(before.projects))assertProjectCapacity(before,plan);
  for(const project of next.projects){const previous=before.projects.find(item=>item.id===project.id);if(!project.cloudChatOnly&&!plan.invitations&&projectSeats(project)>projectSeats(previous||{}))throw Error("Guest mode is local only. Create a free account to invite people.");if(!project.cloudChatOnly&&projectSeats(project)>projectSeats(previous||{})&&plan.members!==null)assertSeatCapacity(projectSeats(project),plan);}
  for(const note of next.notes)assertNoteCapacity(before.notes.find(item=>item.id===note.id),note,plan);
  assertStorageCapacity(before,next,plan);
  if(!plan.chats&&next.messages.length>before.messages.length)throw Error("Guest mode does not include chats. Create a free account for project chats, or upgrade to Premium for DMs and group chats.");
}

/** Starts a clean guest workspace without fictitious teammates or pre-created conversations. @param {object} defaults Existing theme/schema defaults. @returns {object} Fresh local guest state. */
export function guestWorkspace(defaults){return {...structuredClone(defaults),projects:[],notes:[],tasks:[],messages:[],directs:[],sprints:[],recent:[],starred:[],profile:{displayName:"Guest",bio:""}};}



/** Counts owned and joined projects once by canonical shared identity. @param {object} state Account workspace. @returns {number} Unique project count. */
export function accountProjectCount(state){
 return new Set((state.projects||[]).map(item=>item.cloudSpaceId||item.id)).size;
}

/** Rejects a feature without inheriting the project owner's subscription. @param {string} feature Capability key. @param {object} plan User's own policy. */
export function assertAccountFeature(feature,plan=currentPlan()){
 if(plan[feature])return;
 const messages={
  directMessages:"Direct messages require Premium, Business, or Unlimited Solo.",
  standaloneGroups:"Standalone group chats require Premium, Business, or Unlimited Solo.",
  invitations:"Create a free account to send project invitations.",
  vault:"Encrypted vault requires Premium, Business, or Unlimited Solo with account 2FA.",
  chats:"Create a free account to use project chats.",
 };
 throw Error(messages[feature]||"Upgrade your plan to use this feature.");
}
