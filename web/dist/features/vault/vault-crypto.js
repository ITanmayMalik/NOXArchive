const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
export const VAULT_MAX_BYTES=1_048_576;
export const TRANSFER_PREFIX="TLDR-VAULT-1:";

/** Encodes a bounded byte array without spreading large buffers. @param {Uint8Array} bytes Raw bytes. @returns {string} Base64. */
function base64(bytes){let text="";for(let start=0;start<bytes.length;start+=8192)text+=String.fromCharCode(...bytes.subarray(start,start+8192));return btoa(text);}

/** Validates the Android version-one authenticated envelope. @param {string} envelope Base64 payload. @returns {object} Salt, nonce and ciphertext. */
export function parseVaultEnvelope(envelope){
  if(typeof envelope!=="string"||envelope.length>1_500_000)throw Error("Invalid or oversized encrypted vault.");
  const text=envelope.replace(/\s/g,"");if(!text||text.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(text))throw Error("Invalid encrypted vault.");
  let raw;try{raw=Uint8Array.from(atob(text),character=>character.charCodeAt(0));}catch{throw Error("Invalid encrypted vault.");}
  if(raw.length<45||raw[0]!==1)throw Error("Unsupported encrypted vault format.");
  return {salt:raw.slice(1,17),nonce:raw.slice(17,29),ciphertext:raw.slice(29)};
}

/** Derives a non-extractable AES key using Android's PBKDF2 parameters. @param {string} password Vault password. @param {Uint8Array} salt Sixteen-byte salt. @returns {Promise<CryptoKey>} Non-extractable key. */
export async function deriveVaultKey(password,salt){
  if(typeof password!=="string"||password.length>1024||!password.length||salt.length!==16)throw Error("Enter a valid vault password.");
  if(!globalThis.crypto?.subtle)throw Error("Vault encryption requires HTTPS or localhost and a browser with Web Crypto.");
  const bytes=encoder.encode(password);try{const material=await crypto.subtle.importKey("raw",bytes,"PBKDF2",false,["deriveKey"]);return await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600_000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);}finally{bytes.fill(0);}
}

/** Authenticates the envelope against its project scope. @param {CryptoKey} key Derived key. @param {string} scope Project ID or secret-transfer. @param {string} envelope Base64 envelope. @returns {Promise<string>} Authenticated UTF-8 plaintext. */
export async function decryptVault(key,scope,envelope){
  const record=parseVaultEnvelope(envelope);let plain;
  try{plain=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:record.nonce,additionalData:encoder.encode(`TLDR/1/${scope}`),tagLength:128},key,record.ciphertext));return decoder.decode(plain);}catch{throw Error("The password is incorrect, or this encrypted file was changed or belongs to another project.");}finally{plain?.fill(0);}
}

/** Encrypts with a fresh 96-bit nonce and Android-compatible associated data. @param {CryptoKey} key Session key. @param {Uint8Array} salt Original salt. @param {string} scope Project or transfer scope. @param {string} plaintext UTF-8 payload. @returns {Promise<string>} Version-one envelope. */
export async function encryptVault(key,salt,scope,plaintext){
  const plain=encoder.encode(plaintext);if(plain.length>VAULT_MAX_BYTES){plain.fill(0);throw Error("This vault exceeds the local 1 MiB encrypted-content limit.");}
  const nonce=crypto.getRandomValues(new Uint8Array(12));let encrypted;
  try{encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:encoder.encode(`TLDR/1/${scope}`),tagLength:128},key,plain));}finally{plain.fill(0);}
  const output=new Uint8Array(29+encrypted.length);output[0]=1;output.set(salt,1);output.set(nonce,17);output.set(encrypted,29);return base64(output);
}

/** Opens an existing envelope with a newly derived credential. @param {string} password Password. @param {string} scope Authenticated context. @param {string} envelope Saved ciphertext. @returns {Promise<object>} Verified key, salt and plaintext. */
export async function openVaultEnvelope(password,scope,envelope){const {salt}=parseVaultEnvelope(envelope),key=await deriveVaultKey(password,salt);return {key,salt,plaintext:await decryptVault(key,scope,envelope)};}

/** Creates a fresh-salt encrypted record for a new vault or transfer. @param {string} password Password. @param {string} scope Authenticated context. @param {string} plaintext Payload. @returns {Promise<object>} Encrypted envelope and session credential. */
export async function createVaultEnvelope(password,scope,plaintext){const salt=crypto.getRandomValues(new Uint8Array(16)),key=await deriveVaultKey(password,salt);return {key,salt,envelope:await encryptVault(key,salt,scope,plaintext)};}
