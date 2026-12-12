import {workspaceStorageKey} from "../cloud/account-session.js";

/** Merges untouched remote ciphertext and rejects conflicting vault edits before any workspace save. @param {object} before Last committed state. @param {object} next Candidate state. @param {Storage} storage Browser storage. */
export function reconcileVaultStorage(before,next,storage=localStorage){
  let remote;try{const raw=storage.getItem(workspaceStorageKey());if(!raw)return;remote=JSON.parse(raw);}catch{throw Error("Could not verify the saved vault. Reload before saving changes.");}
  for(const project of next.projects){const prior=before.projects.find(item=>item.id===project.id),saved=remote.projects?.find(item=>item.id===project.id);if(prior?.vault&&!saved)throw Error("This vault's project was removed in another tab. Reload before saving.");if(!prior||!saved)continue;
    for(const field of ["vault","webVaultDevice"]){const old=prior[field]||"",local=project[field]||"",external=saved[field]||"";if(external===old||external===local)continue;if(local!==old)throw Error("This vault changed in another tab. Reload and unlock the latest version before saving.");if(external)project[field]=external;else delete project[field];}
  }
}

/** Reads the latest project ciphertext without loading secrets or altering its schema. @param {string} projectId Project identity. @param {Storage} storage Browser storage. @returns {string} Saved envelope, or an empty string. */
export function savedVaultEnvelope(projectId,storage=localStorage){try{const record=JSON.parse(storage.getItem(workspaceStorageKey())||"null");return record?.projects?.find(project=>project.id===projectId)?.vault||"";}catch{throw Error("The saved vault is unavailable. Reload before unlocking or saving.");}}
