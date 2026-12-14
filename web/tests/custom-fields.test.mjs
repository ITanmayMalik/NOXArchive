import test from "node:test";
import assert from "node:assert/strict";
import { addField, removeField, cleanValues, filterByField, sortByField, projectFields, FIELD_LIMIT } from "../dist/features/custom-fields.js";
import { setLinks } from "../dist/features/task-dependencies.js";
import { fromNative, toNative } from "../dist/features/cloud/workspace-adapter.js";
import { readTable, guessMapping, mapRecords } from "../ui/src/pages/sheets/taskImport.js";
import { driveExport } from "../dist/features/drive-client.js";

const make = () => ({ projects: [{ id: "p", name: "P" }], tasks: [] });
const fieldsFor = () => {
  const state = make();
  const text = addField(state, "p", { name: "Customer", type: "text" });
  const number = addField(state, "p", { name: "Budget", type: "number" });
  const date = addField(state, "p", { name: "Launch date", type: "date" });
  const check = addField(state, "p", { name: "Billable", type: "checkbox" });
  const select = addField(state, "p", { name: "Area", type: "select", options: "Web, Android, Web" });
  return { state, text, number, date, check, select, all: projectFields(state.projects[0]) };
};

test("field names, types, options and the limit are validated", () => {
  const { state, select } = fieldsFor();
  assert.deepEqual(select.options, ["Web", "Android"]);
  assert.throws(() => addField(state, "p", { name: "customer", type: "text" }), /already has/);
  assert.throws(() => addField(state, "p", { name: "=1+1", type: "text" }), /cannot start/);
  assert.throws(() => addField(state, "p", { name: "@SUM(A1)", type: "text" }), /cannot start/);
  assert.throws(() => addField(state, "p", { name: "Story points", type: "number" }), /built-in/);
  assert.throws(() => addField(state, "p", { name: "Empty", type: "select", options: " , " }), /options/);
  assert.throws(() => addField(state, "p", { name: "Bad", type: "colour" }), /type/);
  while (projectFields(state.projects[0]).length < FIELD_LIMIT) addField(state, "p", { name: `F${projectFields(state.projects[0]).length}`, type: "text" });
  assert.throws(() => addField(state, "p", { name: "One more", type: "text" }), /up to 15/);
});

test("values are checked by type, and unknown or empty ones are dropped", () => {
  const { all, number, date, check, select, text } = fieldsFor();
  assert.deepEqual(cleanValues(all, { [number.id]: "-2.5", [check.id]: false, [select.id]: "android", [text.id]: "  ", other: "x" }), { [number.id]: -2.5, [select.id]: "Android" });
  assert.throws(() => cleanValues(all, { [number.id]: "lots" }), /number/);
  assert.throws(() => cleanValues(all, { [date.id]: "2026-02-31" }), /YYYY-MM-DD/);
  assert.throws(() => cleanValues(all, { [select.id]: "iOS" }), /one of/);
});

test("filtering and sorting, with empty values last", () => {
  const { number, check } = fieldsFor();
  const tasks = [{ id: "a", fields: { [number.id]: 10 } }, { id: "b" }, { id: "c", fields: { [number.id]: 2, [check.id]: true } }];
  const ids = (list) => list.map((item) => item.id).join("");
  assert.equal(ids(sortByField(tasks, number, "asc")), "cab");
  assert.equal(ids(sortByField(tasks, number, "desc")), "acb");
  assert.equal(ids(filterByField(tasks, number, "2")), "c");
  assert.equal(ids(filterByField(tasks, check, "no")), "ab");
  assert.equal(ids(filterByField(tasks, check, "")), "abc");
});

const account = () => fromNative({ projects: [{ id: "p", name: "P", tasks: [{ id: "a", name: "A" }, { id: "b", name: "B" }] }] }, { projects: [], notes: [], tasks: [], sprints: [], profile: {} });
const roundTrip = (state) => fromNative(toNative(state), state);

test("fields, values and their removal survive account sync", () => {
  const first = account();
  const field = addField(first, "p", { name: "Customer", type: "text" });
  first.tasks[0].fields = { [field.id]: "Acme" };
  const synced = roundTrip(first);
  assert.equal(synced.tasks[0].fields[field.id], "Acme");
  removeField(synced, "p", field.id);
  const after = roundTrip(synced);
  assert.deepEqual(after.tasks[0].fields, {});
  assert.deepEqual(projectFields(after.projects[0]), []);
});

test("removed links and epics stay removed after account sync", () => {
  const first = account();
  setLinks(first, "b", { blockedBy: ["a"] });
  first.tasks[1].epic = "e1";
  const synced = roundTrip(first);
  setLinks(synced, "b", { blockedBy: [] });
  delete synced.tasks[1].epic;
  const after = roundTrip(synced);
  assert.equal(after.tasks[1].blockedBy, undefined);
  assert.equal(after.tasks[1].epic, undefined);
});

test("CSV export and import carry custom fields", () => {
  const { state, text, number, check, all } = fieldsFor();
  state.tasks.push({ id: "t", project: "p", title: "Ship", status: "Done", points: 3, assignee: "Sam", fields: { [text.id]: "=1+1", [number.id]: -4, [check.id]: true } });
  const csv = driveExport(state, "tasks", "p").body;
  assert.match(csv.split("\r\n")[0], /Customer,Budget,Launch date,Billable,Area/);
  assert.match(csv, /"'=1\+1"/);
  const map = (source, fields) => { const table = readTable(source); return mapRecords(table.records, guessMapping(table.header, fields), "x.csv", fields); };
  assert.deepEqual(map(csv, all)[0].task.fields, { [text.id]: "=1+1", [number.id]: -4, [check.id]: true });
  assert.match(map("Summary,Budget\r\nOne,soon", all)[0].error, /Budget must be a number/);
  assert.equal(map("Summary,Budget\r\nOne,5")[0].task.fields, undefined);
});
