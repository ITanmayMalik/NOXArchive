import test from "node:test";
import assert from "node:assert/strict";
import { addVersion, prune, isDue, versionsOf, versionText, diffWords, RETENTION, GAP } from "../dist/features/doc-versions.js";
import { mergeWorkspace } from "../dist/features/cloud/workspace-merge.js";
import { toNative, fromNative } from "../dist/features/cloud/workspace-adapter.js";

const note = (extra = {}) => ({ id: "n", title: "Plan", html: "<p>one</p>", body: "one", ...extra });
let next = 0;
const add = (notes, html, now, planId = "free") => addVersion(notes, "n", { title: "Plan", html }, { now, planId, id: `v${String(++next).padStart(3, "0")}` });

test("keeps a version only when the content changed", () => {
  const notes = [note()];
  assert.ok(add(notes, "<p>one</p>", 1000));
  assert.equal(add(notes, "<p>one</p>", 2000), null);
  assert.ok(add(notes, "<p>two</p>", 3000));
  assert.equal(add(notes, "", 4000), null);
  assert.deepEqual(versionsOf(notes[0]).map((v) => v.html), ["<p>two</p>", "<p>one</p>"]);
  assert.equal(isDue(notes[0], 3000 + GAP - 1), false);
  assert.equal(isDue(notes[0], 3000 + GAP), true);
});

test("prunes by count, age and the workspace budget, keeping the new one", () => {
  const notes = [note()];
  for (let i = 0; i < 30; i++) add(notes, `<p>${i}</p>`, 1000 + i);
  assert.equal(notes[0].versions.length, RETENTION.free.count);
  assert.equal(versionsOf(notes[0])[0].html, "<p>29</p>");
  add(notes, "<p>later</p>", 1000 + 40 * 86_400_000);
  assert.deepEqual(notes[0].versions.map((v) => v.html), ["<p>later</p>"]);
  const two = [note(), { id: "m", versions: [{ id: "old", at: 1, by: "You", title: "", html: "x".repeat(600) }] }];
  two[0].versions = [{ id: "new", at: 2, by: "You", title: "", html: "y".repeat(600) }];
  prune(two, { count: 10, days: 30, bytes: 900 }, 3, "new");
  assert.equal(two[1].versions.length, 0);
  assert.equal(two[0].versions.length, 1);
});

test("two devices adding versions merge without a conflict", () => {
  const wrap = (versions) => ({ projects: [{ id: "p", notes: [{ id: "n", web: { versions } }] }], displayName: "" });
  const first = { id: "a", at: 1 };
  const result = mergeWorkspace(wrap([first]), wrap([first, { id: "b", at: 2 }]), wrap([first, { id: "c", at: 3 }]));
  assert.equal(result.conflicts, 0);
  assert.deepEqual(result.document.projects[0].notes[0].web.versions.map((v) => v.id).sort(), ["a", "b", "c"]);
});

test("history survives the trip through account sync", () => {
  const versions = [{ id: "a", at: 1, by: "You", title: "Plan", html: "<p>old</p>" }];
  const state = { projects: [{ id: "p", name: "P", members: ["You"] }], notes: [note({ project: "p", versions }), note({ id: "loose", versions })], tasks: [], sprints: [], messages: [], directs: [], profile: { displayName: "You" } };
  const back = fromNative(toNative(state), state);
  assert.deepEqual(back.notes.find((n) => n.id === "n").versions, versions);
  assert.deepEqual(back.notes.find((n) => n.id === "loose").versions, versions);
});

test("text and word differences", () => {
  assert.equal(versionText({ html: "<p>a</p><p>b<br>c</p>" }, (s) => s.replace(/<[^>]*>/g, "")), "a\nb\nc");
  assert.deepEqual(diffWords("the old plan", "the new plan"), [
    { type: "same", text: "the " }, { type: "removed", text: "old" }, { type: "added", text: "new" }, { type: "same", text: " plan" },
  ]);
  assert.deepEqual(diffWords("same", "same"), [{ type: "same", text: "same" }]);
  assert.equal(diffWords("a b c d", "e f g h", 3), null);
});
