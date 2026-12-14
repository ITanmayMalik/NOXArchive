import test from "node:test";
import assert from "node:assert/strict";
import { blockers, blocking, openBlockers, setLinks, removeLinks, blockedWarning } from "../dist/features/task-dependencies.js";
import { fromNative, toNative } from "../dist/features/cloud/workspace-adapter.js";

const make = () => ({
  tasks: ["a", "b", "c"].map((id) => ({ id, key: id.toUpperCase(), title: id, project: "p", status: "Not started" }))
    .concat({ id: "x", key: "X", title: "x", project: "other", status: "Not started" }),
});
const names = (items) => items.map((item) => item.id);

test("links read from both directions", () => {
  const state = make();
  setLinks(state, "b", { blockedBy: ["a"], blocks: ["c"] });
  const [, b] = state.tasks;
  assert.deepEqual(names(blockers(state, b)), ["a"]);
  assert.deepEqual(names(blocking(state, b)), ["c"]);
});

test("self links, loops and cross-project links are refused", () => {
  const state = make();
  setLinks(state, "b", { blockedBy: ["a"] });
  setLinks(state, "c", { blockedBy: ["b"] });
  assert.throws(() => setLinks(state, "a", { blockedBy: ["a"] }), /itself/);
  assert.throws(() => setLinks(state, "a", { blockedBy: ["c"] }), /loop/);
  assert.throws(() => setLinks(state, "a", { blockedBy: ["x"] }), /same project/);
  assert.throws(() => setLinks(state, "a", { blockedBy: ["gone"] }), /no longer exists/);
});

test("a link's direction can be reversed in one save", () => {
  const state = make();
  setLinks(state, "b", { blockedBy: ["a"] });
  setLinks(state, "b", { blockedBy: [], blocks: ["a"] });
  assert.deepEqual(names(blockers(state, state.tasks[0])), ["b"]);
  assert.equal(state.tasks[1].blockedBy, undefined);
});

test("blocked only while the blocker is open, with a warning on completion", () => {
  const state = make();
  setLinks(state, "b", { blockedBy: ["a"] });
  state.tasks[1].status = "Done";
  assert.equal(blockedWarning(state, ["b"]), "B is done but still blocked by A.");
  state.tasks[0].status = "Done";
  assert.equal(openBlockers(state, state.tasks[1]).length, 0);
  assert.equal(blockedWarning(state, ["b"]), "");
});

test("deleting an item removes its links", () => {
  const state = make();
  setLinks(state, "b", { blockedBy: ["a"], blocks: ["c"] });
  removeLinks(state, "b");
  assert.equal(state.tasks[1].blockedBy, undefined);
  assert.equal(state.tasks[2].blockedBy, undefined);
});

test("links survive the trip through the account document the Android app shares", () => {
  const document = { projects: [{ id: "p", name: "P", tasks: [{ id: "a", name: "A" }, { id: "b", name: "B" }] }] };
  const state = fromNative(document, { projects: [], notes: [], tasks: [], sprints: [], profile: {} });
  setLinks(state, "b", { blockedBy: ["a"] });
  const back = fromNative(toNative(state), state);
  assert.deepEqual(back.tasks.find((task) => task.id === "b").blockedBy, ["a"]);
});
