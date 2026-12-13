import {accountPlan} from "./cloud/account-session.js";
const MB=1_000_000;
export const PLANS=Object.freeze({
  guest:Object.freeze({id:"guest",name:"Guest",projects:1,members:1,noteBytes:MB,importBytes:MB,uploadBytes:10*MB,storageBytes:50*MB,monthlyCents:0,annualDiscount:0,directMessages:false,invitations:false,standaloneGroups:false,chats:false,vault:false,sync:false,noteScope:"per-note"}),
  free:Object.freeze({id:"free",name:"Free",projects:3,members:10,noteBytes:MB,importBytes:MB,uploadBytes:10*MB,storageBytes:50*MB,monthlyCents:0,annualDiscount:0,directMessages:false,invitations:false,standaloneGroups:false,chats:false,vault:false,sync:true,noteScope:"per-note"}),
  premium:paidPlan({id:"premium",name:"Premium",projects:10,members:25,noteBytes:4*MB,importBytes:4*MB,uploadBytes:50*MB,storageBytes:5000*MB,standardMonthlyCents:999,monthlyCents:999,annualPriceCents:10499,launchDiscount:0,annualDiscount:12.4,chats:true,vault:true,sync:true,noteScope:"per-note"}),
  business:paidPlan({id:"business",name:"Business",perSeat:true,projects:null,members:null,noteBytes:8*MB,importBytes:8*MB,uploadBytes:50*MB,storageBytes:5000*MB,standardMonthlyCents:2499,monthlyCents:2499,annualPriceCents:27499,launchDiscount:0,annualDiscount:8.3,chats:true,vault:true,sync:true,noteScope:"per-note"}),
  solo:paidPlan({id:"solo",name:"Unlimited Solo",projects:null,members:null,noteBytes:8*MB,importBytes:8*MB,uploadBytes:100*MB,storageBytes:null,invitations:false,standaloneGroups:false,standardMonthlyCents:2999,monthlyCents:2999,annualPriceCents:29999,annualRenewalCents:32599,launchDiscount:0,annualDiscount:16.6,chats:true,vault:true,sync:true,noteScope:"per-note"})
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

/** Formats a user-provided dollar price without assuming a billing currency or tax regime. @param {number} cents Amount. @returns {string} Dollar label. */
export function price(cents){return `$${(cents/100).toFixed(2)}`;}

/** Counts canonical UTF-8 content once, including rich formatting and comment threads. @param {object} note Note record. @returns {number} Note size in bytes. */
export function noteBytes(note){return encoder.encode(String(note.html||note.body||"")).byteLength+(note.comments?.length?encoder.encode(JSON.stringify(note.comments)).byteLength:0);}

/** Counts occupied and reserved seats, including the owner and pending invitations. @param {object} project Project record. @returns {number} Seat usage. */
export function projectSeats(project){return new Set([project.owner||"You",...(project.members||[])]).size+new Set((project.pendingInvites||[]).filter(invite=>invite.status==="pending").map(invite=>String(invite.email).toLowerCase())).size;}

/** Restricts a new project while retaining any existing projects above a newly introduced quota. @param {object} state Workspace. @param {object} plan Plan policy. */
export function assertProjectCapacity(state,plan=currentPlan()){if(plan.projects!==null&&accountProjectCount(state)>=plan.projects)throw Error(`${plan.name} allows ${plan.projects} ${plan.projects===1?"project":"projects"}. Owned and joined projects share this limit. Your existing data is kept. View plans to add more.`);}

/** Validates new member/invitation seats with no accidental owner exclusion. @param {number} count Occupied plus reserved seats. @param {object} plan Plan policy. */
export function assertSeatCapacity(count,plan=currentPlan()){if(plan.members!==null&&count>plan.members)throw Error(`${plan.name} allows ${plan.members} ${plan.members===1?"person":"people"} per project, including the owner and pending invitations.`);}

/** Validates changed note capacity, permitting unchanged or reduced legacy content. @param {object} previous Previously saved note. @param {object} next Candidate note. @param {object} plan Plan policy. */
export function assertNoteCapacity(previous,next,plan=currentPlan()){const size=noteBytes(next);if(size>plan.noteBytes&&size>noteBytes(previous||{}))throw Error(`${plan.name} allows ${plan.noteBytes/MB} MB per note, including formatting and comments. Your saved note is unchanged. Shorten this draft or view plans.`);}

/** Guards atomic changes without deleting records on downgrade or quota introduction. @param {object} before Saved workspace. @param {object} next Candidate workspace. @param {object} plan Plan policy. */
export function assertPlanTransition(before,next,plan=currentPlan()){
  const count=items=>accountProjectCount({projects:items});if(plan.projects!==null&&count(next.projects)>plan.projects&&count(next.projects)>count(before.projects))assertProjectCapacity(before,plan);
  for(const project of next.projects){const previous=before.projects.find(item=>item.id===project.id);if(!project.cloudChatOnly&&!plan.invitations&&projectSeats(project)>projectSeats(previous||{}))throw Error("Your plan does not support inviting people. Upgrade to Premium or Business to send invitations.");if(!project.cloudChatOnly&&projectSeats(project)>projectSeats(previous||{})&&plan.members!==null)assertSeatCapacity(projectSeats(project),plan);}
  for(const note of next.notes)assertNoteCapacity(before.notes.find(item=>item.id===note.id),note,plan);
  if(!plan.chats&&next.messages.length>before.messages.length)throw Error("Chats need Premium or above. Messages cannot be created on this plan.");
}

/** Starts a clean guest workspace without fictitious teammates or pre-created conversations. @param {object} defaults Existing theme/schema defaults. @returns {object} Fresh local guest state. */
export function guestWorkspace(defaults){return {...structuredClone(defaults),projects:[],notes:[],tasks:[],messages:[],directs:[],sprints:[],recent:[],starred:[],profile:{displayName:"Guest",bio:""}};}



/** Counts owned and joined projects once by canonical shared identity. @param {object} state Account workspace. @returns {number} Unique project count. */
export function accountProjectCount(state){
 return new Set((state.projects||[]).map(item=>item.cloudSpaceId||item.id)).size;
}

/** Rejects a feature without inheriting the project owner's subscription. @param {string} feature Capability key. @param {object} plan User's own policy. */
export function assertAccountFeature(feature,plan=currentPlan()){
 if(!plan[feature])throw Error(feature==="directMessages"?"Your plan does not support direct messages. Chats need Premium or above.":"Your plan does not support inviting people or creating group chats. Upgrade to Premium or Business.");
}
