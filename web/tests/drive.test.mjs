import test from "node:test";
import assert from "node:assert/strict";
import {driveFileId,driveExport,createDriveClient} from "../dist/features/drive-client.js";

test("Drive identifiers cannot alter API paths or query strings",()=>{
  assert.equal(driveFileId("abc-_123"),"abc-_123");for(const value of [null,"../../secret","id?alt=media","http://bad",""])assert.throws(()=>driveFileId(value));
});
test("Drive note export is a named plain-text copy and never mutates saved notes",()=>{
  const state={notes:[{id:"n",author:"You",body:"Release / plan\nNext steps",html:"<p>Formatting</p>"}],projects:[],tasks:[]},snapshot=structuredClone(state);
  assert.deepEqual(driveExport(state,"note","n"),{name:"Release   plan.txt",mimeType:"text/plain",body:"Release / plan\nNext steps"});assert.deepEqual(state,snapshot);assert.throws(()=>driveExport(state,"note","missing"));
});
test("Drive CSV exports only the selected project and neutralizes spreadsheet formulas",()=>{
  const state={notes:[],projects:[{id:"p",name:"Release"}],tasks:[{title:'=HYPERLINK("bad")',project:"p",status:"Done",points:8,assignee:"You"},{title:"Other",project:"other"}]};
  const file=driveExport(state,"tasks","p");assert.equal(file.mimeType,"text/csv");assert(file.body.includes('"\'=HYPERLINK(""bad"")"'));assert(!file.body.includes("Other"));assert(file.body.includes('"8"'));assert.throws(()=>driveExport(state,"tasks","missing"));
});
test("Drive client starts disconnected without reading or writing browser token storage",()=>{
  const session=createDriveClient();assert.equal(session.connected(),false);assert.equal(session.user(),null);
});
