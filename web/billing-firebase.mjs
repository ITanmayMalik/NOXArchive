import {readFile} from "node:fs/promises";
import {createSign} from "node:crypto";

/** Encodes supported Firestore REST values. @param {unknown} value Plain value. @returns {object} Firestore value. */
function encode(value){if(value===null)return {nullValue:null};if(typeof value==="boolean")return {booleanValue:value};if(typeof value==="number")return {integerValue:String(value)};if(typeof value==="object")return {mapValue:{fields:Object.fromEntries(Object.entries(value).filter(([,item])=>item!==undefined).map(([key,item])=>[key,encode(item)]))}};return {stringValue:String(value)};}
/** Decodes billing records returned by Firestore. @param {object} value Firestore value. @returns {unknown} Plain value. */
function decode(value){if("stringValue"in value)return value.stringValue;if("integerValue"in value)return Number(value.integerValue);if("booleanValue"in value)return value.booleanValue;if("mapValue"in value)return Object.fromEntries(Object.entries(value.mapValue.fields||{}).map(([key,item])=>[key,decode(item)]));return null;}

/** Provides remote Firebase identity verification and privileged atomic billing persistence via official REST APIs. @param {object} config Server configuration. @returns {object} Identity and transaction adapters. */
export function createBillingFirebase(config){
  let cachedToken=null,expires=0,credentials=null;
  const base=`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.project)}/databases/(default)/documents`;
  /** Obtains a short-lived service-account token without putting a secret in command arguments or logs. @returns {Promise<string>} OAuth token. */
  async function accessToken(){
    if(cachedToken&&expires>Date.now()+60_000)return cachedToken;
    credentials ||= JSON.parse(await readFile(config.credentials,"utf8"));
    if(credentials.type!=="service_account"||credentials.project_id!==config.project||!credentials.private_key||!credentials.client_email)throw Error("Billing service account must belong to the configured Firebase project.");
    const now=Math.floor(Date.now()/1000),header=Buffer.from(JSON.stringify({alg:"RS256",typ:"JWT",kid:credentials.private_key_id})).toString("base64url"),payload=Buffer.from(JSON.stringify({iss:credentials.client_email,scope:"https://www.googleapis.com/auth/datastore",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})).toString("base64url"),unsigned=`${header}.${payload}`,signature=createSign("RSA-SHA256").update(unsigned).sign(credentials.private_key,"base64url");
    const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:`${unsigned}.${signature}`}),signal:AbortSignal.timeout(15_000)}),result=await response.json();
    if(!response.ok||!result.access_token)throw Error("Billing service-account authorization failed.");cachedToken=result.access_token;expires=Date.now()+Number(result.expires_in)*1000;return cachedToken;
  }
  /** Sends a scoped Firestore request. @param {string} path Relative route. @param {object} options Request options. @returns {Promise<object|null>} JSON or missing record. */
  async function request(path,options={}){const response=await fetch(base+path,{...options,headers:{Authorization:`Bearer ${await accessToken()}`,"Content-Type":"application/json"},signal:AbortSignal.timeout(15_000)});if(response.status===404)return null;if(!response.ok)throw Error("Billing persistence failed.");return response.json();}
  /** Reads an authoritative billing record. @param {string} path Validated billing path. @returns {Promise<object|null>} Plain record. */
  async function read(path){const document=await request("/"+path);return document?Object.fromEntries(Object.entries(document.fields||{}).map(([key,value])=>[key,decode(value)])):null;}
  /** Commits a set of updates once with transactional read conflict protection. @param {Array<string>} paths Records to read. @param {Function} update Pure record update callback. @returns {Promise<unknown>} Callback result. */
  async function transaction(paths,update){const begin=await request(":beginTransaction",{method:"POST",body:JSON.stringify({options:{readWrite:{}}})}),tx=begin.transaction;let committed=false;try{const records=[],versions=new Map();for(const path of paths){const record=await request(`/${path}?transaction=${encodeURIComponent(tx)}`);versions.set(path,record?.updateTime||null);records.push(record?Object.fromEntries(Object.entries(record.fields||{}).map(([key,value])=>[key,decode(value)])):null);}const result=update(records),writes=(result.writes||[]).map(({path,value})=>({currentDocument:versions.get(path)?{updateTime:versions.get(path)}:{exists:false},update:{name:`projects/${config.project}/databases/(default)/documents/${path}`,fields:encode(value).mapValue.fields}}));await request(":commit",{method:"POST",body:JSON.stringify({transaction:tx,writes})});committed=true;return result.value;}finally{if(!committed)await request(":rollback",{method:"POST",body:JSON.stringify({transaction:tx})}).catch(()=>{});}}
  /** Validates a Firebase ID token against the project's remote Identity Platform endpoint. @param {string} token Firebase ID token. @returns {Promise<object>} Verified UID and email. */
  async function verify(token){const response=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token}),signal:AbortSignal.timeout(15_000)}),result=await response.json(),user=result.users?.[0];if(!response.ok||!user?.emailVerified||user.disabled||!/^[A-Za-z0-9_-]{1,128}$/.test(user.localId))throw Error("A verified Bulletin account is required.");const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));if(claims.aud!==config.project||claims.iss!==`https://securetoken.google.com/${config.project}`||Number(claims.auth_time)<Number(user.validSince||0))throw Error("A current Bulletin sign-in is required.");return {uid:user.localId,email:user.email};}
  return {read,transaction,verify};
}

