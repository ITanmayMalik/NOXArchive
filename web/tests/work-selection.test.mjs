import test from "node:test";
import assert from "node:assert/strict";
import { visibleWorkTasks, changeTaskStatuses } from "../dist/features/work-selection.js";
import { project, work } from "../dist/features/work.js";

/** Provides two isolated projects with estimates and extra issue fields. @returns {object} Mutable test workspace. */
function fixture() {
  return { projects: [{ id: "one", name: "One", description: "Project one", members: ["You"] }, { id: "two", name: "Two", members: ["You"] }],
    tasks: [{ id: "a", key: "BLT-1", title: "First", project: "one", status: "Not started", points: 8, assignee: "You", type: "Feature", detail: "Keep this" }, { id: "b", key: "BLT-2", title: "Second", project: "one", status: "Done", points: 3, assignee: "You", type: "Feature", sprintId: "s-one" }, { id: "c", key: "BLT-3", title: "Other project", project: "two", status: "In review", points: 5, assignee: "You", type: "Feature" }],
    notes: [], messages: [], directs: [], starred: [], sprints: [{ id: "s-one", project: "one", title: "Sprint one", start: "2026-12-01", end: "2026-12-14", status: "active" }] };
}

test("bulk status updates preserve scope, estimates, keys, order and unrelated issue fields", () => {
  const state = fixture();
  assert.equal(changeTaskStatuses(state, ["a", "a", "c", "missing"], "In progress", "one"), true);
  assert.equal(state.tasks[0].status, "In progress");
  assert.equal(state.tasks[0].points, 8);
  assert.equal(state.tasks[0].detail, "Keep this");
  assert.equal(state.tasks[0].key, "BLT-1");
  assert.deepEqual(state.tasks.map((task) => task.id), ["a", "b", "c"]);
  assert.equal(state.tasks[2].status, "In review");
  assert.equal(changeTaskStatuses(state, ["a"], "In progress", "one"), false);
  assert.equal(changeTaskStatuses(state, ["a"], "Invalid", "one"), false);
});

test("visible selection excludes hidden projects and search results, and uses actual sprint assignments", () => {
  const state = fixture();
  assert.deepEqual(visibleWorkTasks(state, { projectFilter: "one", workQuery: "BLT-1" }).map((task) => task.id), ["a"]);
  assert.deepEqual(visibleWorkTasks(state, { projectFilter: "one", workView: "backlog" }).map((task) => task.id), ["a", "b"]);
  assert.deepEqual(visibleWorkTasks(state, { projectFilter: "one", projectView: "backlog", workView: "list" }).map((task) => task.id), ["a", "b"]);
  assert.deepEqual(visibleWorkTasks(state, { projectFilter: "one", projectView: "sprint", sprintId: "foreign-sprint" }).map((task) => task.id), ["b"]);
  assert.deepEqual(visibleWorkTasks(state, { projectFilter: "two", projectView: "sprint" }), []);
});

test("backlog includes completed work in its own selectable status group", () => {
  const html = work(fixture(), {projectFilter:"one",workView:"backlog",selectedTasks:["b"]});
  assert(html.includes('<h2>Completed</h2><span>1 work items · 3 story points</span>'));
  assert(html.includes('data-drop-status="Done"'));
  assert(html.includes('data-task-select="b" checked'));
  assert(html.includes('data-task-status="b"'));
  assert(!html.includes('data-task-select="c"'));
});

test("project workspace exposes six real views and defaults old routes to summary", () => {
  const state = fixture();
  const html = project(state, "one");
  for (const section of ["summary", "backlog", "sprint", "docs", "development", "reports"]) assert(html.includes(`#project/one/${section}`));
  assert(html.includes('data-project-view="summary"'));
  assert(project(state, "one", { projectView: "docs" }).includes('data-action="new-note"'));
  assert(project(state, "two", { projectView: "sprint" }).includes("Plan your first sprint"));
  const backlog = project(state, "one", { projectView: "backlog", selectedTasks: ["a", "c"] });
  assert(backlog.includes("1 selected"));
  assert(backlog.includes('data-task-select="a"'));
  assert(!backlog.includes('data-task-select="c"'));
});
