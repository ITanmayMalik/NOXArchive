import test from "node:test";
import assert from "node:assert/strict";
import {libraryDocuments,documentLibrary} from "../dist/features/document-library.js";
import {breadcrumbs} from "../dist/features/breadcrumbs.js";

test("Docs orders actual recent visits and searches attribution without changing notes",()=>{const state={projects:[{id:"p",name:"Launch"}],notes:[{id:"a",project:"p",author:"Maya",body:"One"},{id:"b",project:"p",author:"You",body:"Two"}],recent:[{kind:"note",id:"b",openedAt:100}]};assert.deepEqual(libraryDocuments(state).map(n=>n.id),["b","a"]);assert.deepEqual(libraryDocuments(state,"maya").map(n=>n.id),["a"]);assert.match(documentLibrary(state),/Recently opened/);assert.equal(state.notes[0].visited,undefined);});
test("breadcrumbs escape labels and only accept hash destinations",()=>{const html=breadcrumbs([{label:"<Home>",href:"#home"},{label:"No script",href:"javascript:alert(1)"}]);assert.match(html,/href="#home"/);assert.match(html,/&lt;Home&gt;/);assert.equal(html.includes("javascript:"),false);assert.match(html,/aria-current="page"/);});
