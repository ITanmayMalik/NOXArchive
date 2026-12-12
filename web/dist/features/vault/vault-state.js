let current={projectId:"",unlocked:false,busy:false,entries:[]};

/** Publishes only a redacted vault snapshot to rendering code. @param {object} snapshot Safe session metadata. */
export function publishVaultState(snapshot){current={...snapshot,entries:snapshot.entries.map(({id,name,environment})=>({id,name,environment}))};}

/** Returns redacted state only for the active project. @param {string} projectId Project identity. @returns {object} Locked or redacted unlocked state. */
export function vaultState(projectId){return current.projectId===projectId?current:{projectId,unlocked:false,busy:false,entries:[]};}
