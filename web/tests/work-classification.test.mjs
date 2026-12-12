import test from "node:test";
import assert from "node:assert/strict";
import {addWorkType,removeWorkType,createEpic,updateEpic,deleteEpic,epicProgress,projectWorkTypes,resolveClassification,epicOf,nestTasks,taskTotals} from "../dist/features/work-classification.js";

const make = () => ({ projects: [{ id: "p", name: "P" }], tasks: [{ id: "a", project: "p", type: "Task", status: "Done", points: 3 }, { id: "b", project: "p", type: "Design", status: "Not started", points: 2 }] });
let n = 0; const mid = () => `e${++n}`;

test("custom types are unique, bounded and removable", () => {
  const s = make();
  assert.deepEqual(projectWorkTypes(s.projects[0]), ["Story", "Bug"]);
  assert.equal(addWorkType(s, "p", "  Design  "), "Design");
  assert.throws(() => addWorkType(s, "p", "design"));
  assert.throws(() => addWorkType(s, "p", "bug"));
  assert.throws(() => addWorkType(s, "p", ""));
  assert.throws(() => removeWorkType(s, "p", "Story"));
  assert.equal(removeWorkType(s, "p", "Design"), 1);
  assert.equal(s.tasks[1].type, "Story");
});

test("legacy types stay selectable and bad submissions fall back safely", () => {
  const s = make();
  assert(projectWorkTypes(s.projects[0], "Quality").includes("Quality"));
  assert.deepEqual(resolveClassification(s, "p", "Nonsense", "nope"), { type: "Story", epic: "", parent: "" });
});

test("epics group work without being work items", () => {
  const s = make();
  const epic = createEpic(s, "p", { name: "Launch" }, mid);
  assert.throws(() => createEpic(s, "p", { name: "launch" }, mid));
  s.tasks[0].epic = epic.id; s.tasks[1].epic = epic.id;
  assert.deepEqual(epicProgress(s, epic, "p"), { count: 2, done: 1, points: 5, donePoints: 3 });
  assert.equal(epicOf(s, s.tasks[0]).name, "Launch");
  updateEpic(s, "p", epic.id, { name: "Public launch" });
  assert.equal(epicOf(s, s.tasks[0]).name, "Public launch");
  assert.equal(deleteEpic(s, "p", epic.id), 2);
  assert.equal(s.tasks.length, 2, "work items survive epic deletion");
  assert.equal(s.tasks[0].epic, undefined);
});

test("tasks sit under a story, inherit its epic and nest beneath it", () => {
  const s = make();
  s.tasks[0].epic = "e1"; s.tasks[0].type = "Story";
  s.tasks.push({ id: "c", project: "p", type: "Task", parent: "a", status: "Done", points: 1 });
  assert.deepEqual(resolveClassification(s, "p", "Bug", "", "", "a"), { type: "Task", epic: "e1", parent: "a" });
  assert.equal(resolveClassification(s, "p", "Bug", "", "", "c").parent, "", "a task cannot be a parent");
  assert.equal(resolveClassification(s, "p", "Bug", "", "", "a", "a").parent, "", "an item cannot be its own parent");
  assert.deepEqual(taskTotals(s, s.tasks[0]), { count: 1, done: 1 });
  assert.deepEqual(nestTasks([s.tasks[2], s.tasks[0], s.tasks[1]]).map((r) => [r.task.id, r.child]), [["a", false], ["c", true], ["b", false]]);
  assert.deepEqual(nestTasks([s.tasks[2]]).map((r) => r.child), [false], "orphaned tasks stay visible");
});

import {assignSprint} from "../dist/features/project-management.js";
test("moving a story moves its tasks, but a task alone moves by itself", () => {
  const s = { projects: [{ id: "p" }], sprints: [{ id: "s1", project: "p", status: "planned" }], tasks: [{ id: "st", project: "p", status: "Not started" }, { id: "t1", project: "p", parent: "st", status: "Not started" }, { id: "t2", project: "p", parent: "st", status: "Not started" }] };
  assert.equal(assignSprint(s, "st", "s1"), true);
  assert.deepEqual(s.tasks.map((t) => t.sprintId), ["s1", "s1", "s1"]);
  assert.equal(assignSprint(s, "st", ""), true);
  assert.deepEqual(s.tasks.map((t) => t.sprintId), ["", "", ""]);
  assignSprint(s, "t1", "s1");
  assert.deepEqual(s.tasks.map((t) => t.sprintId), ["", "s1", ""]);
});
