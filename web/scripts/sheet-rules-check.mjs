// Firestore rules for live sheets. Run: firebase emulators:exec --only firestore --project demo-nox-sheets "node scripts/sheet-rules-check.mjs"
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import * as sdk from "firebase/firestore";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8787").split(":");
const env = await initializeTestEnvironment({ projectId: "demo-nox-sheets", firestore: { host, port: Number(port), rules: await readFile(new URL("../../firestore.rules", import.meta.url), "utf8") } });
const space = "alice_11111111-1111-1111-1111-111111111111", sheetId = "22222222-2222-2222-2222-222222222222", other = "33333333-3333-3333-3333-333333333333";
let checks = 0;
const ok = async (p) => { await assertSucceeds(p); checks++; }, no = async (p) => { await assertFails(p); checks++; };
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await sdk.setDoc(sdk.doc(db, "contextChatSpaces", space), { title: "P", ownerUid: "alice", createdAt: new Date() });
    for (const name of ["alice", "bobby"]) await sdk.setDoc(sdk.doc(db, "contextChatSpaces", space, "members", name), { name, owner: name === "alice" });
  });
  const db = (name) => env.authenticatedContext(name, { email_verified: true, email: `${name}@example.invalid` }).firestore();
  const alice = db("alice"), bob = db("bobby"), carol = db("carol");
  const at = (store, ...path) => sdk.doc(store, "contextChatSpaces", space, "sheets", ...path);
  const meta = (uid) => ({ title: "Budget", ownerUid: uid, createdAt: sdk.serverTimestamp(), parts: 1 });
  const share = (store, uid, id) => { const batch = sdk.writeBatch(store); batch.set(at(store, id), meta(uid)); batch.set(at(store, id, "base", "0"), { data: "{}" }); return batch.commit(); };
  const op = (store, by, data = "[]") => sdk.setDoc(at(store, sheetId, "ops", crypto.randomUUID()), { by, at: sdk.serverTimestamp(), data });
  const list = (store, name, size) => sdk.getDocs(sdk.query(sdk.collection(store, "contextChatSpaces", space, "sheets", sheetId, name), sdk.limit(size)));

  await no(share(carol, "carol", other));
  await no(share(alice, "bobby", sheetId));
  await ok(share(alice, "alice", sheetId));
  await no(sdk.setDoc(at(alice, sheetId, "base", "1"), { data: "x" }));
  await ok(sdk.getDoc(at(bob, sheetId)));
  await ok(sdk.getDocs(sdk.query(sdk.collection(bob, "contextChatSpaces", space, "sheets"), sdk.limit(100))));
  await ok(list(bob, "base", 40));
  await ok(op(alice, "alice"));
  await ok(op(bob, "bobby"));
  await ok(list(bob, "ops", 500));
  await no(op(bob, "alice"));
  await no(op(carol, "carol"));
  await no(op(alice, "alice", "x".repeat(200001)));
  await no(sdk.getDoc(at(carol, sheetId)));
  await no(list(carol, "ops", 10));
  await no(list(bob, "ops", 501));
  const here = { name: "Bobby", tab: "first", r: 1, c: 2, at: sdk.serverTimestamp() };
  await ok(sdk.setDoc(at(bob, sheetId, "presence", "bobby"), here));
  await no(sdk.setDoc(at(bob, sheetId, "presence", "alice"), here));
  await no(sdk.setDoc(at(bob, sheetId, "presence", "bobby"), { ...here, r: 6000 }));
  await ok(list(alice, "presence", 50));
  await ok(sdk.deleteDoc(at(bob, sheetId, "presence", "bobby")));
  await ok(sdk.updateDoc(at(bob, sheetId), { title: "Renamed" }));
  await no(sdk.updateDoc(at(bob, sheetId), { ownerUid: "bobby" }));
  await no(sdk.deleteDoc(at(bob, sheetId)));
  await env.withSecurityRulesDisabled(async (context) => { await sdk.setDoc(sdk.doc(context.firestore(), "contextProjectClosures", space), { ownerUid: "alice" }); });
  await no(op(bob, "bobby"));
  await no(sdk.getDoc(at(bob, sheetId)));
  await env.withSecurityRulesDisabled(async (context) => { await sdk.deleteDoc(sdk.doc(context.firestore(), "contextProjectClosures", space)); });
  await ok(sdk.deleteDoc(at(alice, sheetId)));
  console.log(`sheet rules: ${checks} checks passed`);
} finally { await env.cleanup(); }
