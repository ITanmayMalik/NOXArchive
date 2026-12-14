import test from "node:test";
import assert from "node:assert/strict";
import { projectStatuses, statusOf, applyStatus, carryStatus, addStatus, updateStatus, reorderStatus, removeStatus, DEFAULT_STATUSES, STATUS_LIMIT } from "../dist/features/workflow.js";
import { fromNative, toNative } from "../dist/features/cloud/workspace-adapter.js";
import { keyboardTaskMove } from "../dist/features/task-movement.js";
import { driveExport } from "../dist/features/drive-client.js";
import { readTable, guessMapping, mapRecords } from "../ui/src/pages/sheets/taskImport.js";

const account = () => fromNative({ projects: [{ id: "p", name: "P", tasks: [{ id: "a", name: "A", status: "Not started" }, { id: "b", name: "B", status: "Done" }] }] }, { projects: [], notes: [], tasks: [], sprints: [], profile: {} });
const roundTrip = (state) => fromNative(toNative(state), state);
const P = (state) => state.projects[0];
const T = (state, id) => state.tasks.find((t) => t.id === id);
const names = (state) => projectStatuses(P(state)).map((s) => s.name);

test("untouched projects use the four defaults and store nothing", () => {
  const state = account();
  assert.equal(projectStatuses(P(state)), DEFAULT_STATUSES);
  applyStatus(P(state), T(state, "a"), "In review");
  assert.equal(T(state, "a").status, "In review");
  assert.equal(T(state, "a").stage, undefined);
});

test("a custom status stores a standard value and survives account sync", () => {
  const state = account();
  const qa = addStatus(state, "p", { name: "QA", category: "progress", color: "amber" });
  assert.deepEqual(names(state), ["Not started", "In progress", "In review", "QA", "Done"]);
  applyStatus(P(state), T(state, "a"), qa.id);
  const native = toNative(state).projects[0].tasks[0];
  assert.equal(native.status, "In progress");
  const synced = roundTrip(state);
  assert.equal(statusOf(P(synced), T(synced, "a")).name, "QA");
});

test("a status changed on Android wins over the remembered stage", () => {
  const state = account();
  const qa = addStatus(state, "p", { name: "QA", category: "progress" });
  applyStatus(P(state), T(state, "a"), qa.id);
  const document = toNative(state);
  document.projects[0].tasks[0].status = "Done";
  const after = fromNative(document, state);
  assert.equal(statusOf(P(after), T(after, "a")).name, "Done");
});

test("renaming Done still stores Done", () => {
  const state = account();
  updateStatus(state, "p", "Done", { name: "Shipped" });
  applyStatus(P(state), T(state, "a"), "Done");
  assert.equal(toNative(state).projects[0].tasks[0].status, "Done");
  assert.equal(statusOf(P(state), T(state, "b")).name, "Shipped");
});

test("removing moves items, and each category keeps a status", () => {
  const state = account();
  const blocked = addStatus(state, "p", { name: "Waiting", category: "todo" });
  applyStatus(P(state), T(state, "a"), blocked.id);
  assert.deepEqual(removeStatus(state, "p", blocked.id, "In progress"), ["a"]);
  assert.equal(T(state, "a").status, "In progress");
  assert.throws(() => removeStatus(state, "p", "Done", "In progress"), /at least one “Done”/);
  assert.throws(() => removeStatus(state, "p", "Not started", "Done"), /at least one “To do”/);
  assert.throws(() => removeStatus(state, "p", "In review", "In review"), /Choose where/);
  removeStatus(state, "p", "In review", "Done");
  const synced = roundTrip(state);
  assert.deepEqual(names(synced), ["Not started", "In progress", "Done"]);
  assert.equal(statusOf(P(synced), T(synced, "a")).name, "In progress");
});

test("completed sprint work keeps its standard value when its status is removed", () => {
  const state = account();
  const qa = addStatus(state, "p", { name: "QA", category: "progress" });
  state.sprints = [{ id: "s", project: "p", status: "completed" }];
  applyStatus(P(state), T(state, "a"), qa.id);
  T(state, "a").sprintId = "s";
  assert.deepEqual(removeStatus(state, "p", qa.id, "Done"), []);
  assert.equal(T(state, "a").status, "In progress");
  assert.equal(statusOf(P(state), T(state, "a")).name, "In progress");
});

test("names, order and the limit", () => {
  const state = account();
  assert.throws(() => addStatus(state, "p", { name: "done", category: "done" }), /already has/);
  assert.throws(() => addStatus(state, "p", { name: "=1", category: "done" }), /cannot start/);
  reorderStatus(state, "p", "In review", -1);
  assert.deepEqual(names(state), ["Not started", "In review", "In progress", "Done"]);
  while (projectStatuses(P(state)).length < STATUS_LIMIT) addStatus(state, "p", { name: `S${projectStatuses(P(state)).length}`, category: "progress" });
  assert.throws(() => addStatus(state, "p", { name: "More", category: "progress" }), /up to 12/);
});

test("moving to another project keeps the kind of status", () => {
  const state = account();
  const shipped = addStatus(state, "p", { name: "Archived", category: "done" });
  const other = { id: "q" };
  assert.equal(carryStatus(P(state), other, shipped.id), "Done");
  assert.equal(carryStatus(other, P(state), "In review"), "In review");
});

test("Alt+arrows follow the project's own order", () => {
  const state = account();
  const qa = addStatus(state, "p", { name: "QA", category: "progress" });
  applyStatus(P(state), T(state, "a"), "In review");
  assert.deepEqual(keyboardTaskMove(state, "a", "ArrowRight"), { status: qa.id, beforeId: null });
  assert.deepEqual(keyboardTaskMove(state, "b", "ArrowLeft"), { status: qa.id, beforeId: null });
});

test("CSV export and import use the project's status names", () => {
  const state = account();
  const qa = addStatus(state, "p", { name: "QA", category: "progress" });
  applyStatus(P(state), T(state, "a"), qa.id);
  const csv = driveExport(state, "tasks", "p").body;
  assert.match(csv, /"A","QA"/);
  const table = readTable("Summary,Status\r\nOne,qa\r\nTwo,completed\r\nThree,nonsense");
  const rows = mapRecords(table.records, guessMapping(table.header), "x.csv", [], projectStatuses(P(state)));
  assert.deepEqual([rows[0].task.status, rows[0].task.stage], ["In progress", qa.id]);
  assert.deepEqual([rows[1].task.status, rows[1].task.stage], ["Done", undefined]);
  assert.match(rows[2].error, /Unsupported status/);
});
