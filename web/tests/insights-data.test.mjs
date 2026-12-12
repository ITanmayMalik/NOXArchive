import test from "node:test";
import assert from "node:assert/strict";
import { insightsData, taskPoints } from "../dist/features/insights-data.js";
import { renderInsights } from "../dist/features/insights.js";

/** Creates asymmetric counts and estimates so charts cannot silently use task counts. @returns {object} Two-project workspace. */
function fixture() { return { projects: [{id:"a",name:"Alpha"},{id:"b",name:"Beta"}], tasks: [{id:"1",project:"a",points:8,status:"Done"},{id:"2",project:"a",points:2,status:"In review"},{id:"3",project:"b",points:3,status:"In progress"},{id:"4",project:"b",points:0,status:"Not started"}] }; }

test("default charts measure story points, preserving unfinished review and zero estimates", () => {
  const data = insightsData(fixture());
  assert.equal(data.metric, "points"); assert.equal(data.total, 13); assert.equal(data.done, 8); assert.equal(data.remaining, 5); assert.equal(data.count, 4); assert.equal(data.estimatedCount, 3);
  assert.equal(data.groups.reduce((sum,group)=>sum+group.value,0), data.total);
  assert.equal(data.projects[0].total, 10); assert.equal(data.projects[1].remaining, 3);
});
test("project and item controls use the same scoped snapshot without mutating records", () => {
  const state=fixture(), before=JSON.stringify(state);
  const points=insightsData(state,{projectFilter:"a"}), items=insightsData(state,{projectFilter:"b",metric:"items"});
  assert.equal(points.total,10); assert.equal(points.projects.length,1); assert.equal(items.total,2); assert.equal(items.done,0); assert.equal(items.groups[0].value,1);
  assert.equal(JSON.stringify(state),before); assert.equal(insightsData(state,{projectFilter:"missing"}).total,0);
});
test("missing invalid negative and infinite estimates never become chart segments", () => {
  for(const value of [undefined,null,"",-3,NaN,Infinity,"not a number"]) assert.equal(taskPoints({points:value}),0);
  assert.equal(taskPoints({points:"2.5"}),2.5);
  const data=insightsData({projects:[],tasks:[{project:"gone",points:2,status:"Legacy"}]});
  assert.equal(data.remaining,2); assert.equal(data.groups.at(-1).label,"Other status"); assert.equal(data.projects[0].name,"Unavailable project");
});
test("empty and unestimated screens avoid NaN and fabricated rings while explaining their scope", () => {
  for(const state of [{projects:[],tasks:[]},{projects:[{id:"a",name:"A"}],tasks:[{project:"a",status:"Done",points:0}]}]) {
    const html=renderInsights(state); assert(!html.includes("NaN")); assert(!html.includes("Infinity")); assert(!html.includes("insights-segment")); assert(html.includes("No story points to chart")); assert(html.includes("sprint burndowns below use recorded"));
  }
});
test("charts expose names quantities percentages and a data table with escaped project labels", () => {
  const state=fixture(); state.projects[0].name='<script>alert(1)</script>';
  const html=renderInsights(state); assert(html.includes('role="img"')); assert(html.includes('<title id="insights-status-title">')); assert(html.includes("Completed: 8 story points")); assert(html.includes("View project data")); assert(!html.includes("<script>")); assert(html.includes("&lt;script&gt;"));
  assert(html.includes('class="insights-bar-segment')); assert(!html.includes('style="'), "Chart geometry must work with the site's strict style CSP");
});

