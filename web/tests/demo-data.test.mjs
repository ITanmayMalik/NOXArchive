import test from "node:test";
import assert from "node:assert/strict";
import {demoWorkspace} from "../dist/features/demo-data.js";
import {PROJECT_ICONS,PROJECT_COLORS} from "../dist/features/project-create-data.js";

test("demo workspace is internally consistent and exceeds every free-tier limit", () => {
  const s = demoWorkspace();
  assert.equal(s.version, 1);
  assert(s.projects.length > 3, "more projects than the Free plan allows");
  const ids = (list) => list.map((x) => x.id);
  for (const list of [s.projects, s.tasks, s.notes, s.messages, s.sprints, s.directs]) assert.equal(new Set(ids(list)).size, list.length, "unique ids");
  const projectIds = new Set(ids(s.projects)), sprintById = new Map(s.sprints.map((x) => [x.id, x]));
  for (const p of s.projects) { assert(PROJECT_ICONS.includes(p.icon), p.icon); assert(PROJECT_COLORS.includes(p.color), p.color); }
  for (const t of s.tasks) { assert(projectIds.has(t.project)); assert.match(t.key, /^BLT-[1-9]\d*$/); if (t.sprintId) assert.equal(sprintById.get(t.sprintId)?.project, t.project); }
  assert.equal(new Set(s.tasks.map((t) => t.key)).size, s.tasks.length);
  assert(s.nextTaskNumber > s.tasks.length);
  for (const n of s.notes) assert(projectIds.has(n.project));
  const channels = new Set([...projectIds, ...s.directs.map((d) => d.id)]);
  for (const m of s.messages) assert(channels.has(m.channel));
  for (const project of projectIds) assert(s.sprints.filter((x) => x.project === project && x.status === "active").length <= 1);
});
