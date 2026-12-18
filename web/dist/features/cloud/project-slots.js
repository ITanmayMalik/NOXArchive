/** Reserves one of five shared project slots atomically for a Free account. @param {object} sdk Firebase API. @param {object} db Firestore. @param {object} tx Active transaction with no pending writes. @param {string} uid Member account. @param {string} spaceId Project chat. @returns {Promise<Function>} Deferred slot write after all transaction reads. */
export async function projectSlotWrite(sdk,db,tx,uid,spaceId){
 const grant=(await tx.get(sdk.doc(db,"billingAccounts",uid))).data();
 if(grant&&["active","trialing"].includes(grant.status)&&["premium","business","solo"].includes(grant.plan))return ()=>{};
 const slots=await Promise.all([0,1,2,3,4].map(async index=>{const ref=sdk.doc(db,"contextAccounts",uid,"projectSlots",String(index));return {ref,data:(await tx.get(ref)).data()};}));
 let chosen=slots.find(slot=>slot.data?.spaceId===spaceId)||slots.find(slot=>!slot.data);
 if(!chosen)for(const slot of slots){const link=await tx.get(sdk.doc(db,"contextAccounts",uid,"chatLinks",slot.data.spaceId));const closed=link.exists()?await tx.get(sdk.doc(db,"contextProjectClosures",slot.data.spaceId)):null;if(!link.exists()||closed?.exists()){chosen=slot;break;}}
 if(!chosen)throw Error("Free allows 5 projects total, including owned and joined projects. Leave a project or upgrade before joining another.");
 return ()=>tx.set(chosen.ref,{spaceId});
}
