import test from "node:test";
import assert from "node:assert/strict";
import {passageAnchor,resolvePassage} from "../dist/features/note-anchors.js";

test("passage anchors preserve UTF-16 offsets and reject empty or invalid selections",()=>{
  const body="A 📝 precise passage ends here";
  const start=body.indexOf("precise"),anchor=passageAnchor(body,start,start+7);
  assert.deepEqual(resolvePassage(body,anchor),{start,end:start+7});
  assert.equal(passageAnchor(body,1,1),null);assert.equal(passageAnchor(body,-1,4),null);assert.equal(passageAnchor("   ",0,3),null);
});
test("unrelated edits relocate a passage using its surrounding context",()=>{
  const body="Intro "+"a".repeat(40)+" selected passage "+"b".repeat(40)+" ending";
  const start=body.indexOf("selected"),anchor=passageAnchor(body,start,start+16);
  assert.deepEqual(resolvePassage("Inserted "+body,anchor),{start:start+9,end:start+25});
  assert.equal(resolvePassage(body.replace("selected passage","edited passage"),anchor),null);
});
test("ambiguous repeated text is never silently attached to a different passage",()=>{
  const body="Left quoted right",anchor=passageAnchor(body,5,11);
  assert.equal(resolvePassage(body+" "+body,anchor),null);
  assert.equal(resolvePassage("Different quoted context",anchor),null);
});
