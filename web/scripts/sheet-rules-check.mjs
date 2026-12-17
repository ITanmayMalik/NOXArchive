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
  await ok(sdk.setDoc(at(bob, sheetId, "presence", "bobby"), { ...here, c: 249 }));
  await no(sdk.setDoc(at(bob, sheetId, "presence", "bobby"), { ...here, c: 250 }));
  await ok(list(alice, "presence", 50));
  await ok(sdk.deleteDoc(at(bob, sheetId, "presence", "bobby")));
  await ok(sdk.updateDoc(at(bob, sheetId), { title: "Renamed" }));
  await no(sdk.updateDoc(at(bob, sheetId), { ownerUid: "bobby" }));
  await no(sdk.deleteDoc(at(bob, sheetId)));
  // Folding: only changes older than five minutes, only as a whole step, and only then may members delete them.
  const ago = (minutes) => sdk.Timestamp.fromMillis(Date.now() - minutes * 60000);
  const [oldOp, newOp] = ["44444444-4444-4444-4444-444444444444", "55555555-5555-5555-5555-555555555555"];
  await env.withSecurityRulesDisabled(async (context) => {
    const raw = context.firestore();
    await sdk.updateDoc(at(raw, sheetId), { createdAt: ago(60) });
    await sdk.setDoc(at(raw, sheetId, "ops", oldOp), { by: "alice", at: ago(20), data: "[]" });
    await sdk.setDoc(at(raw, sheetId, "ops", newOp), { by: "alice", at: ago(1), data: "[]" });
  });
  const folding = (store, gen, upto, extra = {}, was = 1) => { const batch = sdk.writeBatch(store); batch.set(at(store, sheetId, "base", `${gen}-0`), { data: "{}" }); batch.update(at(store, sheetId), { gen, parts: 1, was, upto, lastOp: oldOp, ...extra }); return batch.commit(); };
  await no(sdk.deleteDoc(at(bob, sheetId, "ops", oldOp)));
  await no(sdk.setDoc(at(bob, sheetId, "base", "1-0"), { data: "x" }));
  await no(folding(carol, 1, ago(15)));
  await no(folding(bob, 1, ago(1)));
  await no(folding(bob, 2, ago(15)));
  await no(folding(bob, 1, ago(15), { ownerUid: "bobby" }));
  await no(sdk.updateDoc(at(bob, sheetId), { gen: 1, parts: 1, was: 1, upto: ago(15), lastOp: oldOp }));
  await ok(folding(bob, 1, ago(15)));
  await ok(sdk.deleteDoc(at(bob, sheetId, "ops", oldOp)));
  await no(sdk.deleteDoc(at(bob, sheetId, "ops", newOp)));
  await no(sdk.deleteDoc(at(bob, sheetId, "base", "0")));
  await no(folding(bob, 2, ago(30)));
  await ok(folding(bob, 2, ago(10)));
  await ok(sdk.deleteDoc(at(bob, sheetId, "base", "0")));
  await no(sdk.deleteDoc(at(bob, sheetId, "base", "1-0")));
  await env.withSecurityRulesDisabled(async (context) => { await sdk.setDoc(sdk.doc(context.firestore(), "contextProjectClosures", space), { ownerUid: "alice" }); });
  await no(op(bob, "bobby"));
  await no(sdk.getDoc(at(bob, sheetId)));
  await env.withSecurityRulesDisabled(async (context) => { await sdk.deleteDoc(sdk.doc(context.firestore(), "contextProjectClosures", space)); });
  await ok(sdk.deleteDoc(at(alice, sheetId)));
  console.log(`sheet rules: ${checks} checks passed`);
} finally { await env.cleanup(); }
