import test from "node:test";
import assert from "node:assert/strict";
import {pbkdf2Sync,createDecipheriv} from "node:crypto";
import {createVaultEnvelope,openVaultEnvelope,encryptVault,parseVaultEnvelope} from "../dist/features/vault/vault-crypto.js";
import {parseDotEnv,formatDotEnv} from "../dist/features/vault/vault-dotenv.js";
import {createVaultSession} from "../dist/features/vault/vault-session.js";
import {reconcileVaultStorage} from "../dist/features/vault/vault-storage.js";
const password="test-only passphrase 2026";

test("web crypto opens the deterministic fixture used by the Android compatibility test",async()=>{
 const envelope="AQABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhtV1GH5Vv7Sr2qCLI0TOIAcYa3Kchuz3p7Gm1hKC629MiVMqS2PLBd402xl5KSDsQ==";
 assert.equal((await openVaultEnvelope("ApolloDemo!42","demo-apollo",envelope)).plaintext,'{"value":"cross-platform 🟢"}');
});

test("AES-GCM vault writes are authenticated, scope-bound and use fresh nonces",async()=>{
 const original=await createVaultEnvelope(password,"project-one",'["sample"]');assert.equal(original.key.extractable,false);
 assert.equal((await openVaultEnvelope(password,"project-one",original.envelope)).plaintext,'["sample"]');
 await assert.rejects(openVaultEnvelope("wrong password","project-one",original.envelope));await assert.rejects(openVaultEnvelope(password,"project-two",original.envelope));
 const next=await encryptVault(original.key,original.salt,"project-one",'["sample"]');assert.notEqual(next,original.envelope);assert.deepEqual(parseVaultEnvelope(next).salt,original.salt);
 const tampered=Buffer.from(original.envelope,"base64");tampered[tampered.length-1]^=1;await assert.rejects(openVaultEnvelope(password,"project-one",tampered.toString("base64")));
 const {salt,nonce,ciphertext}=parseVaultEnvelope(original.envelope),raw=pbkdf2Sync(password,salt,600_000,32,"sha256"),decipher=createDecipheriv("aes-256-gcm",raw,nonce);decipher.setAAD(Buffer.from("TLDR/1/project-one"));decipher.setAuthTag(ciphertext.slice(-16));assert.equal(Buffer.concat([decipher.update(ciphertext.slice(0,-16)),decipher.final()]).toString(),'["sample"]');raw.fill(0);
});

test("dotenv imports are atomic, literal and round-trip Android-compatible quoting",()=>{
 const records=parseDotEnv('export API_KEY="secret\\nvalue\\$literal"\nEMPTY=\nURL=https://example.com/#part # comment\nSINGLE=\'literal\\n\'',"Production");assert.equal(records[0].value,"secret\nvalue$literal");assert.equal(records[2].value,"https://example.com/#part");assert.equal(records[3].value,"literal\\n");
 assert.deepEqual(parseDotEnv(formatDotEnv(records),"Production"),records);
 for(const source of ['A=one\nA=two','wrong name=value','KEY="unfinished','KEY="value" trailing'])assert.throws(()=>parseDotEnv(source));
});

test("vault session publishes only redacted metadata and rolls back failed encrypted writes",async()=>{
 let stored="",save=true;const session=createVaultSession({getEnvelope:()=>stored,commit:(_,expected,next)=>{if(!save||stored!==expected)return false;stored=next;return true;}});
 await session.create("p",password);await session.add([{name:"API_KEY",value:"fixture-secret-value",environment:"Development"}]);const first=stored;
 assert(!JSON.stringify(session.snapshot()).includes("fixture-secret-value"));assert(!stored.includes("fixture-secret-value"));assert.equal(session.reveal(session.snapshot().entries[0].id),"fixture-secret-value");
 save=false;await assert.rejects(session.add([{name:"OTHER",value:"not persisted",environment:"Production"}]));assert.equal(stored,first);assert.equal(session.snapshot().entries.length,1);save=true;
 await assert.rejects(session.add([{name:"API_KEY",value:"duplicate",environment:"Development"}]));assert.equal(stored,first);
 session.lock();assert.equal(session.snapshot().entries.length,0);assert.throws(()=>session.reveal("missing"));await session.unlock("p",password);assert.equal(session.snapshot().entries.length,1);
 const transfer=await session.transfer(session.snapshot().entries[0].id,"recipient transfer passphrase");await session.importTransfer(transfer,"recipient transfer passphrase","Production");assert.equal(session.snapshot().entries.length,2);
 const id=session.snapshot().entries[0].id;await session.edit(id,{name:"RENAMED",environment:"Development"});assert.equal(session.reveal(id),"fixture-secret-value");await session.edit(id,{name:"RENAMED",environment:"Development",value:""});assert.equal(session.reveal(id),"");
 await assert.rejects(session.remove("missing"));assert.equal(session.snapshot().entries.length,2);await session.remove(id);assert.equal(session.snapshot().entries.length,1);
});

test("locking during password derivation prevents a late unlock or plaintext publication",async()=>{
 const created=await createVaultEnvelope(password,"p","[]"),session=createVaultSession({getEnvelope:()=>created.envelope,commit:()=>{throw Error("must not write");}}),pending=session.unlock("p",password);session.lock();await assert.rejects(pending);assert.equal(session.snapshot().unlocked,false);assert.equal(session.snapshot().entries.length,0);
});

test("cross-tab ciphertext changes merge only untouched fields and reject conflicting edits",()=>{
 const before={projects:[{id:"p",vault:"old"}]},next=structuredClone(before),storage={getItem:()=>JSON.stringify({projects:[{id:"p",vault:"remote"}]})};reconcileVaultStorage(before,next,storage);assert.equal(next.projects[0].vault,"remote");next.projects[0].vault="local edit";assert.throws(()=>reconcileVaultStorage(before,next,storage));
});

test("an open vault stays open past the two-factor window, for the same account only",async()=>{
 const {vaultPermitted}=await import("../dist/features/vault/vault-access.js");
 const stale={allowed:false,entitled:true,uid:"a"};
 assert.equal(vaultPermitted(stale,true,"a"),true);assert.equal(vaultPermitted(stale,false,"a"),false);
 assert.equal(vaultPermitted({...stale,uid:"b"},true,"a"),false);assert.equal(vaultPermitted({...stale,entitled:false},true,"a"),false);
});

test("accounts with 2FA enabled are allowed into the vault without periodic re-verification",async()=>{
 const {webVaultAccess}=await import("../dist/features/vault/vault-access.js");
 const {setAccountSession,setAccountPlan}=await import("../dist/features/cloud/account-session.js");
 try{
  setAccountSession({uid:"u",email:"u@example.test",username:"u",mfa:true,authTime:Date.now()-86_400_000});
  setAccountPlan("premium");
  assert.equal(webVaultAccess().allowed,true);
  setAccountSession({uid:"u",email:"u@example.test",username:"u",mfa:false,authTime:Date.now()});
  setAccountPlan("premium");
  assert.equal(webVaultAccess().allowed,false);
 }finally{setAccountSession(null);}
});

test("wrong vault passwords lock for 5, then 10, then 15 minutes, and a right one clears it",async()=>{
 const {lockoutLeft,recordWrongPassword,clearWrongPasswords,clock}=await import("../dist/features/vault/vault-lockout.js");
 const data=new Map(),store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const waits=[];let now=1_000_000;
 for(let i=1;i<=20;i++){const {wait}=recordWrongPassword("p",now,store);if(wait){waits.push(wait/60_000);assert.equal(lockoutLeft("p",now,store),wait);now+=wait;assert.equal(lockoutLeft("p",now,store),0);}}
 assert.deepEqual(waits,[5,10,15,15]);assert.equal(recordWrongPassword("q",now,store).left,4);
 clearWrongPasswords("p",store);assert.equal(recordWrongPassword("p",now,store).left,4);assert.equal(clock(299_000),"4:59");
});

test("open vault syncs updated remote entries with matching salt and locks if salt changes",async()=>{
 let remote=(await createVaultEnvelope(password,"p",JSON.stringify([{id:"k1",name:"API",value:"one",environment:"Development"}]))).envelope;
 const session=createVaultSession({getEnvelope:()=>remote,commit:(id,expected,next)=>{remote=next;return true;}});
 await session.unlock("p",password);
 assert.deepEqual(session.snapshot().entries,[{id:"k1",name:"API",environment:"Development"}]);
 const opened=await openVaultEnvelope(password,"p",remote);
 remote=await encryptVault(opened.key,opened.salt,"p",JSON.stringify([{id:"k1",name:"API",value:"one",environment:"Development"},{id:"k2",name:"PROD",value:"two",environment:"Production"}]));
 assert.equal(await session.syncEnvelope("p"),"updated");
 assert.equal(session.snapshot().entries.length,2);
 assert.equal(session.reveal("k2"),"two");
 remote=(await createVaultEnvelope("different-passphrase","p","[]")).envelope;
 assert.equal(await session.syncEnvelope("p"),"locked");
 assert.equal(session.snapshot().unlocked,false);
});
