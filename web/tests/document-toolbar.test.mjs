import test from "node:test";
import assert from "node:assert/strict";
import {documentToolbar} from "../dist/features/document-toolbar.js";
import {commentsPanel} from "../dist/features/note-comments.js";

test("formatting groups retain stable commands and accessible selection-only commenting",()=>{
  const toolbar=documentToolbar();
  for(const group of ["History","Text style","Text emphasis","Paragraph alignment","Lists","Insert"])assert.ok(toolbar.includes(`aria-label="${group}"`));
  for(const control of ["doc-font","doc-size","doc-paragraph"])assert.ok(toolbar.includes(`id="${control}"`));
  assert.equal(toolbar.includes("Add comment"),false); assert.ok(toolbar.includes("More formatting"));
});
test("the new-comment composer starts hidden and offers no whole-document fallback",()=>{
  const panel=commentsPanel();assert.match(panel,/<form id="note-comment-form" hidden>/);assert.match(panel,/Select text on the page/);assert.equal(panel.includes("whole document"),false);assert.match(panel,/Cancel comment/);
});

