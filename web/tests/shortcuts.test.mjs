import test from "node:test";
import assert from "node:assert/strict";
import { resolveShortcut, shortcutReferences, recentShortcutRecords, toggledShortcutRecords, readNavigationPreferences, saveNavigationPreferences, NAVIGATION_STORAGE_KEY } from "../dist/features/workspace-shortcuts.js";

/** Supplies a small current workspace without seeded visit or star history. @returns {object} Test workspace. */
function workspace() {
  return { projects: [{ id: "p1", name: "Launch" }, { id: "p2", name: "Mobile" }], notes: [{ id: "n1", project: "p1", author: "Maya", body: "Release notes\nBody" }], directs: [{ id: "d1", name: "Alex" }] };
}

test("shortcut resolution distinguishes projects, documents, project chats and direct messages", () => {
  const state = workspace();
  assert.equal(resolveShortcut(state, { kind: "project", id: "p1" }).href, "#project/p1");
  assert.equal(resolveShortcut(state, { kind: "note", id: "n1" }).title, "Release notes");
  assert.equal(resolveShortcut(state, { kind: "chat", id: "p1" }).type, "Project chat");
  assert.equal(resolveShortcut(state, { kind: "chat", id: "d1" }).type, "Direct message");
  assert.equal(resolveShortcut(state, { kind: "unknown", id: "p1" }), null);
  assert.equal(resolveShortcut(state, { kind: "note", id: "removed" }), null);
});
test("recent history records actual valid visits only, deduplicates and retains twenty newest identities", () => {
  const state = workspace();
  assert.deepEqual(shortcutReferences(state, "recent"), []);
  assert.equal(recentShortcutRecords(state, "project", "missing"), null);
  state.recent = recentShortcutRecords(state, "project", "p1", 100);
  state.recent = recentShortcutRecords(state, "note", "n1", 200);
  state.recent = recentShortcutRecords(state, "project", "p1", 300);
  assert.deepEqual(state.recent.map((item) => item.id), ["p1", "n1"]);
  state.projects.push(...Array.from({ length: 30 }, (_, index) => ({ id: `extra-${index}`, name: `Project ${index}` })));
  for (let index = 0; index < 30; index++) state.recent = recentShortcutRecords(state, "project", `extra-${index}`, 400 + index);
  assert.equal(state.recent.length, 20); assert.equal(state.recent[0].id, "extra-29");
});
test("stars toggle immutably and stale deleted records never render", () => {
  const state = workspace(); state.starred = [{ kind: "project", id: "gone" }, { kind: "note", id: "n1" }, { kind: "note", id: "n1" }];
  const previous = structuredClone(state.starred), next = toggledShortcutRecords(state, "chat", "d1");
  assert.equal(next.added, true); assert.deepEqual(state.starred, previous);
  assert.deepEqual(next.records, [{ kind: "chat", id: "d1" }, { kind: "note", id: "n1" }]);
  state.starred = next.records; const remove = toggledShortcutRecords(state, "chat", "d1");
  assert.equal(remove.added, false); assert.deepEqual(remove.records, [{ kind: "note", id: "n1" }]);
  state.projects = []; assert.deepEqual(shortcutReferences(state).map((item) => item.id), ["d1"]);
});
test("recent references reject invalid timestamps and sort repeated identities by newest visit", () => {
  const state = workspace(); state.recent = [{ kind: "project", id: "p1", openedAt: 100 }, { kind: "project", id: "p2", openedAt: "invalid" }, { kind: "project", id: "p1", openedAt: 200 }, { kind: "note", id: "n1", openedAt: 1e99 }];
  assert.deepEqual(shortcutReferences(state, "recent"), [{ kind: "project", id: "p1", openedAt: 200 }]);
});
test("sidebar preferences persist separately and recover safely from blocked or malformed storage", () => {
  const values = new Map(), storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.deepEqual(readNavigationPreferences(storage), { collapsed: false, projectsExpanded: true });
  assert.equal(saveNavigationPreferences({ collapsed: true, projectsExpanded: false }, storage), true);
  assert.deepEqual(readNavigationPreferences(storage), { collapsed: true, projectsExpanded: false });
  assert.equal(values.has(NAVIGATION_STORAGE_KEY), true);
  values.set(NAVIGATION_STORAGE_KEY, '{"collapsed":"yes","projectsExpanded":null}');
  assert.deepEqual(readNavigationPreferences(storage), { collapsed: false, projectsExpanded: true });
  assert.equal(saveNavigationPreferences({ collapsed: true }, { setItem() { throw Error("blocked"); } }), false);
});
