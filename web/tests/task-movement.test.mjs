import test from "node:test";
import assert from "node:assert/strict";
import {initial,totals} from "../dist/store.js";
import {ensureTaskKeys,allocateTaskKey,moveTask,keyboardTaskMove} from "../dist/features/task-movement.js";

test("legacy keys become stable through reorder and deletion without being reused",()=>{
  const state=ensureTaskKeys(structuredClone(initial));
  const first=state.tasks[0];const original=first.key;
  moveTask(state,first.id,"Done");assert.equal(state.tasks.find(task=>task.id===first.id).key,original);
  const next=allocateTaskKey(state);state.tasks=state.tasks.filter(task=>task.id!==first.id);
  assert.notEqual(allocateTaskKey(state),next);assert.notEqual(allocateTaskKey(state),original);
});
test("moving across workflow preserves identity, project and estimates and updates completed points",()=>{
  const state=ensureTaskKeys(structuredClone(initial));const previous=structuredClone(state.tasks[0]);const before=totals(state.tasks);
  assert.equal(moveTask(state,previous.id,"Done"),true);
  assert.deepEqual(state.tasks.find(task=>task.id===previous.id),{...previous,status:"Done"});
  assert.equal(totals(state.tasks).done,before.done+previous.points);
});
test("same-lane reordering persists insertion order and self-drops or unknown targets do nothing",()=>{
  const state=ensureTaskKeys(structuredClone(initial));
  const lane=state.tasks.filter(task=>task.status==="In progress");
  assert.equal(moveTask(state,lane[1].id,"In progress",lane[0].id),true);
  assert.deepEqual(state.tasks.filter(task=>task.status==="In progress").map(task=>task.id),[lane[1].id,lane[0].id]);
  const saved=JSON.stringify(state);
  assert.equal(moveTask(state,lane[1].id,"Done",lane[1].id),false);
  assert.equal(moveTask(state,lane[1].id,"Invalid"),false);
  assert.equal(moveTask(state,"missing","Done"),false);
  assert.equal(moveTask(state,lane[1].id,"Done","missing"),false);
  assert.equal(JSON.stringify(state),saved);
});
test("keyboard status moves stop at workflow edges",()=>{
  const state=ensureTaskKeys(structuredClone(initial));const notStarted=state.tasks.find(task=>task.status==="Not started");
  assert.equal(keyboardTaskMove(state,notStarted.id,"ArrowLeft"),null);
  assert.deepEqual(keyboardTaskMove(state,notStarted.id,"ArrowRight"),{status:"In progress",beforeId:null});
});
