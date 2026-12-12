import test from "node:test";
import assert from "node:assert/strict";
import { sampleRepository, githubUrl } from "../dist/features/github/github-data.js";
import { layoutGraph, authorClass } from "../dist/features/github/github-graph.js";

test("graph runs oldest to newest with the default branch on the top lane", () => {
  const data = sampleRepository(), g = layoutGraph(data);
  assert.equal(g.lanes[0], "main");
  const xs = g.commits.map(c => g.pos.get(c.sha).x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  assert.ok(g.edges.length >= g.commits.length - 1);
  const laneY = new Map();
  for (const c of g.commits) { const y = g.pos.get(c.sha).y; assert.equal(laneY.get(c.branch) ?? y, y); laneY.set(c.branch, y); }
  assert.equal(Math.min(...laneY.values()), laneY.get("main"));
});
test("authors get stable colours and outward links must be github.com over https", () => {
  assert.equal(authorClass("zed"), authorClass("zed"));
  assert.equal(githubUrl("https://github.com/o/r/pull/1").startsWith("https://github.com/"), true);
  for (const bad of ["http://github.com/x", "https://evil.example/github.com", "javascript:alert(1)", "https://user:pw@github.com/x"]) assert.equal(githubUrl(bad), "");
});
