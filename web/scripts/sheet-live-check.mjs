// Two signed-in people editing one shared sheet against the Firestore emulator, through the real rules.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { initializeTestEnvironment, assertFails } from "@firebase/rules-unit-testing";
import * as sdk from "firebase/firestore";
import { shareSheet, listShared, joinSheet, unshareSheet } from "../ui/src/pages/sheets/collab/live.js";
import { emptyData, setCells, insertRows } from "../ui/src/pages/sheets/model.js";
import { toWorkbook } from "../ui/src/pages/sheets/workbook.js";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8787").split(":");
const env = await initializeTestEnvironment({ projectId: "demo-nox-live", firestore: { host, port: Number(port), rules: await readFile(new URL("../../firestore.rules", import.meta.url), "utf8") } });
const space = "alice_11111111-1111-1111-1111-111111111111";
const until = async (test, what) => { for (let i = 0; i < 200; i++) { if (test()) return; await new Promise((r) => setTimeout(r, 50)); } throw Error(`timed out waiting for ${what}`); };
const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));
const on = (book, fn) => book.map((t, i) => (i === 0 ? { ...t, data: fn(t.data) } : t));
const cell = (p, r, c) => p.book[0].data.rows[r]?.[c] ?? "";
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await sdk.setDoc(sdk.doc(db, "contextChatSpaces", space), { title: "P", ownerUid: "alice", createdAt: new Date() });
    for (const name of ["alice", "bobby"]) await sdk.setDoc(sdk.doc(db, "contextChatSpaces", space, "members", name), { name, owner: name === "alice" });
  });
  const client = (uid) => ({ sdk, uid, db: env.authenticatedContext(uid, { email_verified: true }).firestore() });
  const alice = client("alice"), bob = client("bobby"), carol = client("carol");
  const id = await shareSheet(alice, space, "Budget", [{ id: "first", name: "Sheet1", data: fill([["Who", "Sold"], ["Ann", "3"], ["Bo", "5"]]) }]);
  assert.deepEqual(await listShared(bob, space), [{ id, title: "Budget", ownerUid: "alice" }]);
  await assertFails(listShared(carol, space));
  const join = async (who) => {
    const person = { book: null, title: "", people: [], errors: [], ended: false };
    person.live = await joinSheet(who, space, id, { name: who.uid, onBook: (book) => { person.book = book; }, onPeople: (p) => { person.people = p; }, onTitle: (t) => { person.title = t; }, onError: (e) => person.errors.push(e), onEnded: () => { person.ended = true; } });
    person.edit = (fn) => { person.book = on(person.book, fn); person.live.send(person.book); };
    return person;
  };
  const a = await join(alice), b = await join(bob);
  a.edit((d) => setCells(d, [{ r: 3, c: 0, v: "Cy" }]));
  await until(() => cell(b, 3, 0) === "Cy", "Bobby to see Alice's cell");
  // At the same moment: Alice inserts a row above, Bobby edits Bo's number below it.
  a.edit((d) => insertRows(d, 1));
  b.edit((d) => setCells(d, [{ r: 2, c: 1, v: "50" }]));
  await until(() => cell(a, 3, 1) === "50" && cell(b, 3, 1) === "50", "both to have Bo's new number on Bo's row");
  assert.equal(cell(b, 3, 0), "Bo");
  // Many quick edits from both, then the same result on both sides.
  for (let i = 0; i < 25; i++) { a.edit((d) => setCells(d, [{ r: 10 + i, c: 0, v: `a${i}` }, { r: 9, c: 3, v: `a${i}` }])); b.edit((d) => setCells(d, [{ r: 10 + i, c: 1, v: `b${i}` }, { r: 9, c: 3, v: `b${i}` }])); }
  await until(() => cell(a, 34, 1) === "b24" && cell(b, 34, 0) === "a24", "the quick edits to arrive");
  await new Promise((r) => setTimeout(r, 1000));
  assert.deepEqual(toWorkbook(a.book), toWorkbook(b.book));
  b.live.here("first", 4, 2);
  await until(() => a.people.some((p) => p.uid === "bobby" && p.r === 4 && p.c === 2), "Alice to see where Bobby is");
  // A large paste, and someone who opens the sheet afterwards.
  a.edit((d) => setCells(d, Array.from({ length: 3000 }, (_, r) => ({ r: r + 50, c: 2, v: "x".repeat(100) }))));
  await until(() => cell(b, 3049, 2).length === 100, "the large paste");
  const late = await join(client("bobby"));
  assert.deepEqual(toWorkbook(late.book), toWorkbook(a.book));
  b.live.rename("Household budget");
  await until(() => a.title === "Household budget", "the new name to arrive");
  await unshareSheet(alice, space, id);
  await until(() => b.ended, "Bobby to be told sharing stopped");
  assert.deepEqual(await listShared(alice, space), []);
  assert.equal(a.errors.length + b.errors.length, 0, String(a.errors[0] ?? b.errors[0]));
  [a, b, late].forEach((p) => p.live.stop());
  console.log("live sheet: two people share, edit at once, converge, see each other, and stop sharing - PASS");
} finally { await env.cleanup(); }
