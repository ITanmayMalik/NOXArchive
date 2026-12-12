import {setAccountSession,setAccountPlan} from "../dist/features/cloud/account-session.js";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, load, save, totals, esc, initials } from "../dist/store.js";
import { projectAssignees, normalizeAssignee } from "../dist/store.js";
import { home } from "../dist/features/overview.js";
import { work, insights } from "../dist/features/work.js";
import { chats } from "../dist/features/chats.js";
/** Installs an isolated browser-storage stand-in for persistence checks. @returns {Map} Saved values. */
function storage() {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  return values;
}
test("sample workspace maintains referential integrity", () => {
  const ids = new Set(initial.projects.map((p) => p.id));
  for (const task of initial.tasks) {
    assert(ids.has(task.project));
    assert(Number.isInteger(task.points) && task.points >= 0);
  }
  for (const note of initial.notes) assert(ids.has(note.project));
  for (const message of initial.messages)
    assert(
      ids.has(message.channel) ||
        initial.directs.some((d) => d.id === message.channel),
    );
});
test("story point totals use done estimates, not issue count", () =>
  assert.deepEqual(
    totals([
      { status: "Done", points: 8 },
      { status: "In review", points: 3 },
      { status: "Not started", points: 5 },
    ]),
    { total: 16, done: 8, remaining: 8, percent: 50 },
  ));
test("state persists independent content across reloads", () => {
  storage().set("bulletin.workspace.v1",JSON.stringify(initial));
  const state = load();
  state.notes[0].body = "Saved thought";
  state.messages.push({
    id: "new",
    channel: "p1",
    sender: "You",
    body: "Hello",
    time: "Now",
  });
  assert(save(state));
  assert.equal(load().notes[0].body, "Saved thought");
  assert.equal(load().messages.at(-1).body, "Hello");
});
test("broken browser storage recovers without corrupting seed data", () => {
  const values = storage();
  values.set("bulletin.workspace.v1", "broken");
  assert.equal(load().projects.length, 0);
  const first = load();
  first.projects.pop();
  assert.equal(load().projects.length, 0);
  globalThis.localStorage = {
    getItem() {
      throw Error("Denied");
    },
    setItem() {
      throw Error("Full");
    },
  };
  assert.equal(load().projects.length, 0);
  assert.equal(save(initial), false);
});
test("user content is escaped in list, board, and messages", () => {
  const state = structuredClone(initial);
  state.projects[0].name = "<img src=x onerror=alert(1)>";
  state.tasks[0].title = "<script>bad()</script>";
  state.messages[0].body = "<iframe>unsafe</iframe>";
  assert(!home(state).includes("<img src=x"));
  assert(!work(state, { workView: "board" }).includes("<script>bad"));
  assert(
    !chats(state, { chatTab: "project", channel: "p1" }).includes(
      "<iframe>unsafe",
    ),
  );
  assert.equal(esc('"<&'), "&quot;&lt;&amp;");
});
test("two conversation tabs render threads without project-folder routing", () => {
  setAccountSession({uid:"paid-fixture"});setAccountPlan("premium");
  const html = chats(initial, { chatTab: "direct", channel: "dm-maya" });
  setAccountSession(null);
  assert(html.includes("Group chats"));
  assert(html.includes("Direct Messages"));
  assert(html.includes('data-action="open-chat"'));
  assert(!html.includes('data-action="open-project"'));
  assert(html.includes("Hey! Could you take a look"));
});
test("chart describes current scope honestly", () => {
  const html = insights(initial);
  assert(html.includes("sprint burndowns below use recorded"));
  assert(!html.includes("<canvas"));
  assert.equal(initials("Maya Chen"), "MC");
});

test("assignees are restricted to the selected project's membership", () => {
  assert.deepEqual(projectAssignees(initial, "p2"), [
    "Unassigned",
    "You",
    "Maya Chen",
  ]);
  assert.equal(normalizeAssignee(initial, "p2", "Alex Morgan"), "Unassigned");
  assert.equal(normalizeAssignee(initial, "p3", "Alex Morgan"), "Alex Morgan");
  assert.equal(normalizeAssignee(initial, "missing", "You"), "Unassigned");
  const changed = structuredClone(initial);
  changed.projects.find((p) => p.id === "p3").members = ["You"];
  assert.equal(normalizeAssignee(changed, "p3", "Alex Morgan"), "Unassigned");
});


