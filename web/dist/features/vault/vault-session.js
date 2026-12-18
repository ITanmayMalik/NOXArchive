import {createVaultEnvelope,openVaultEnvelope,encryptVault,decryptVault,parseVaultEnvelope,TRANSFER_PREFIX,VAULT_MAX_BYTES} from "./vault-crypto.js";

/** Validates decrypted records without rendering, logging or retaining diagnostic copies. @param {unknown} value Decrypted JSON. @returns {Array<object>} Bounded Android-compatible records. */
export function validateSecrets(value){
  if(!Array.isArray(value)||value.length>1000)throw Error("Invalid or oversized vault contents.");const ids=new Set(),names=new Set();
  return value.map(row=>{if(!row||typeof row.id!=="string"||!row.id||row.id.length>200||ids.has(row.id)||typeof row.name!=="string"||!row.name.trim()||row.name.length>120||typeof row.value!=="string"||new TextEncoder().encode(row.value).length>65_536)throw Error("This encrypted file contains invalid secret records.");ids.add(row.id);const environment=row.environment==="Production"?"Production":"Development",identity=`${environment}\0${row.name}`;if(names.has(identity))throw Error("This vault contains duplicate key names in one environment.");names.add(identity);return {id:row.id,name:row.name,value:row.value,environment};});
}

/** Owns a single short-lived decrypted vault; snapshots never expose secret values or keys. @param {object} options Ciphertext read/write adapters. @param {Function} options.getEnvelope Current project envelope. @param {Function} options.commit Atomically saves ciphertext against an expected revision. @returns {object} Operations of a password-opened vault. */
export function createVaultSession({getEnvelope,commit}){
  let key=null,salt=null,entries=[],projectId="",envelope="",generation=0,busy=false;
  /** Drops in-memory references and invalidates in-flight crypto results. */
  function lock(){generation++;key=null;salt?.fill(0);salt=null;entries.length=0;entries=[];envelope="";busy=false;}
  /** Returns redacted labels for the UI, never values or credentials. @returns {object} Safe UI state. */
  function snapshot(){return {projectId,unlocked:!!key,busy,entries:entries.map(({id,name,environment})=>({id,name,environment}))};}
  /** Parses plaintext JSON without echoing its contents in a parser error. @param {string} plaintext Authenticated JSON. @returns {unknown} Parsed payload. */
  function payload(plaintext){try{return JSON.parse(plaintext);}catch{throw Error("This encrypted file has invalid vault contents.");}}
  /** Runs one operation at a time and rejects results produced after locking. @param {Function} execute Async operation. @returns {Promise<unknown>} Operation result. */
  async function run(execute){if(busy)throw Error("Wait for the current vault operation to finish.");busy=true;const token=generation;
    /** Checks that the original session still owns this operation. */
    function alive(){if(token!==generation)throw Error("Vault locked. Unlock it and try again.");}
    try{return await execute(alive);}finally{if(token===generation)busy=false;}
  }
  /** Checks the current revision before a password recheck or a write. */
  function ready(){if(!key)throw Error("Unlock the vault first.");let current;try{current=getEnvelope(projectId);}catch(error){lock();throw error;}if(current!==envelope){lock();throw Error("The vault changed. Unlock the latest version before continuing.");}}
  /** Writes one encrypted revision and publishes plaintext only after successful storage. @param {Array<object>} next Proposed entries. @param {Function} alive Session generation check. @returns {Promise<void>} Successful commit. */
  async function write(next,alive){ready();const safe=validateSecrets(next),serialized=JSON.stringify(safe);if(new TextEncoder().encode(serialized).length>VAULT_MAX_BYTES)throw Error("This local vault exceeds 1 MiB.");const encrypted=await encryptVault(key,salt,projectId,serialized);alive();ready();if(!commit(projectId,envelope,encrypted))throw Error("The encrypted change could not be saved. The existing vault was kept.");envelope=encrypted;entries=safe;}
  /** One decrypted record of the open vault. @param {string} id Secret identity. @returns {object} Record. */
  function record(id){ready();const secret=entries.find(item=>item.id===id);if(!secret)throw Error("This key no longer exists.");return secret;}
  /** Opens an existing encrypted project vault. @param {string} id Project identity. @param {string} password Vault password. @returns {Promise<void>} Verified unlocked session. */
  async function unlock(id,password){lock();projectId=id;return run(async alive=>{const saved=getEnvelope(id);if(!saved)throw Error("Create this project vault first.");const opened=await openVaultEnvelope(password,id,saved);alive();const records=validateSecrets(payload(opened.plaintext));if(getEnvelope(id)!==saved)throw Error("The vault changed while unlocking. Try again.");key=opened.key;salt=opened.salt;entries=records;envelope=saved;});}
  /** Creates a password-protected empty vault without retaining the password. @param {string} id Project identity. @param {string} password New password. @returns {Promise<void>} Saved encrypted vault. */
  async function create(id,password){if(password.length<12)throw Error("Use a vault password with at least 12 characters.");lock();projectId=id;return run(async alive=>{if(getEnvelope(id))throw Error("This project already has a vault.");const created=await createVaultEnvelope(password,id,"[]");alive();if(getEnvelope(id)||!commit(id,"",created.envelope))throw Error("The vault could not be created. Existing data was kept.");key=created.key;salt=created.salt;entries=[];envelope=created.envelope;});}
  /** Adds a complete validated batch without overwriting existing names. @param {Array<object>} drafts New secret drafts. @returns {Promise<void>} Saved encrypted revision. */
  async function add(drafts){return run(async alive=>{ready();if(!drafts.length)throw Error("Add at least one key.");const next=[...entries,...drafts.map(draft=>({id:crypto.randomUUID(),name:String(draft.name||"").trim(),value:String(draft.value??""),environment:draft.environment==="Production"?"Production":"Development"}))];await write(next,alive);});}
  /** One value of the open vault, for showing or copying. @param {string} id Secret identity. @returns {string} Value. */
  function reveal(id){return record(id).value;}
  /** Every record of one environment, for a .env file. @param {string} environment Development or Production. @returns {Array<object>} Name and value pairs. */
  function plaintext(environment){ready();return entries.filter(item=>item.environment===environment).map(({name,value})=>({name,value}));}
  /** Removes a secret with a successful encrypted save. @param {string} id Secret identity. @returns {Promise<void>} Saved removal. */
  async function remove(id){return run(async alive=>{record(id);await write(entries.filter(item=>item.id!==id),alive);});}
  /** Edits metadata or an explicitly replaced value in the open vault. @param {string} id Secret identity. @param {object} changes Name, environment and optional new value. @returns {Promise<void>} Saved encrypted revision. */
  async function edit(id,changes){return run(async alive=>{record(id);await write(entries.map(item=>item.id===id?{...item,name:String(changes.name||"").trim(),environment:changes.environment==="Production"?"Production":"Development",...(changes.value===undefined?{}:{value:String(changes.value)})}:item),alive);});}
  /** Creates Android's encrypted single-secret transfer from the open vault. @param {string} id Secret identity. @param {string} transferPassword Recipient transfer password. @returns {Promise<string>} Encrypted transfer text. */
  async function transfer(id,transferPassword){return run(async alive=>{const secret=record(id);if(transferPassword.length<12)throw Error("Use a separate transfer password with at least 12 characters.");const encrypted=await createVaultEnvelope(transferPassword,"secret-transfer",JSON.stringify({label:secret.name,value:secret.value}));alive();const text=TRANSFER_PREFIX+encrypted.envelope;if(text.length>65_536)throw Error("This key is too large for an Android-compatible encrypted transfer.");return text;});}
  /** Imports an authenticated Android transfer into the selected environment. @param {string} text Transfer file contents. @param {string} password Transfer password. @param {string} environment Destination environment. @returns {Promise<void>} Saved secret. */
  async function importTransfer(text,password,environment){return run(async alive=>{ready();if(typeof text!=="string"||text.length>65_536||!text.trim().startsWith(TRANSFER_PREFIX))throw Error("Choose a valid encrypted secret transfer file.");const opened=await openVaultEnvelope(password,"secret-transfer",text.trim().slice(TRANSFER_PREFIX.length));alive();const row=payload(opened.plaintext);if(!row||typeof row.label!=="string"||typeof row.value!=="string")throw Error("Invalid encrypted secret transfer.");await write([...entries,{id:crypto.randomUUID(),name:row.label,value:row.value,environment}],alive);});}
  /** Reconciles an updated remote/sibling-tab ciphertext without locking when derived key/salt still matches. */
  async function syncEnvelope(id){if(!key||projectId!==id)return "idle";let saved;try{saved=getEnvelope(id);}catch{lock();return "locked";}if(saved===envelope)return "unchanged";if(!saved){lock();return "locked";}try{const parsed=parseVaultEnvelope(saved);if(!salt||parsed.salt.length!==salt.length||parsed.salt.some((b,i)=>b!==salt[i])){lock();return "locked";}const token=generation,plain=await decryptVault(key,id,saved),records=validateSecrets(payload(plain));if(token!==generation||projectId!==id)return "idle";if(getEnvelope(id)!==saved)return syncEnvelope(id);entries=records;envelope=saved;return "updated";}catch{lock();return "locked";}}
  return {snapshot,lock,unlock,create,add,reveal,plaintext,remove,edit,transfer,importTransfer,syncEnvelope};
}
