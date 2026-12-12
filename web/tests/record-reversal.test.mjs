import test from "node:test";
import assert from "node:assert/strict";
import {recordReversal} from "../dist/features/record-reversal.js";

test("reversal restores only changed fields and retains later records and edits",()=>{
  const before={tasks:[{id:"a",status:"Done",title:"Original"},{id:"b",status:"In review"}]};
  const after={tasks:[{id:"a",status:"Not started",title:"Original"},{id:"b",status:"In review"}]};
  const reverse=recordReversal(before,after);
  const state={tasks:[{id:"a",status:"Not started",title:"New title"},{id:"b",status:"Done"},{id:"c",status:"In progress"}]};
  reverse(state);
  assert.deepEqual(state.tasks,[{id:"a",status:"Done",title:"New title"},{id:"b",status:"Done"},{id:"c",status:"In progress"}]);
});
test("reversal leaves a later change to the same field alone",()=>{
  const reverse=recordReversal({tasks:[{id:"a",status:"Done"}]},{tasks:[{id:"a",status:"Not started"}]});
  const state={tasks:[{id:"a",status:"In review"}]};reverse(state);
  assert.equal(state.tasks[0].status,"In review");
});
test("deleted records are restored once without replacing newer collections",()=>{
  const reverse=recordReversal({links:[{id:"a",url:"https://example.com"}]},{links:[]});
  const state={links:[{id:"b",url:"https://example.org"}]};reverse(state);reverse(state);
  assert.deepEqual(state.links.map(item=>item.id),["a","b"]);
});
