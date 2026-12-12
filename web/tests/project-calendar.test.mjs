import test from "node:test";
import assert from "node:assert/strict";
import {calendarDays,calendarAgenda,validCalendarDay} from "../dist/features/project-calendar.js";

test("calendar handles leap years, Monday-first boundaries and invalid dates",()=>{
 assert(validCalendarDay("2028-02-29"));assert(!validCalendarDay("2027-02-29"));
 const days=calendarDays("2028-02");assert.equal(days.length,42);assert.equal(new Date(`${days[0]}T12:00:00`).getDay(),1);
 assert(days.includes("2028-02-29"));assert.throws(()=>calendarDays("2028-13"));
});
test("agenda uses only real dates and sprints in the selected project",()=>{
 const state={tasks:[{id:"a",project:"p",due:"2028-02-29"},{id:"b",project:"other",due:"2028-02-29"},{id:"c",project:"p"}],sprints:[{id:"s",project:"p",start:"2028-02-28",end:"2028-03-01"}]};
 assert.deepEqual(calendarAgenda(state,"p","2028-02-29").tasks.map(t=>t.id),["a"]);
 assert.equal(calendarAgenda(state,"p","2028-03-01").sprints.length,1);
 assert.equal(calendarAgenda(state,"p","2028-03-02").sprints.length,0);
});
