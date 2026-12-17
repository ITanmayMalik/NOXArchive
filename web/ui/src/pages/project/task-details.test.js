import { describe, expect, it } from "vitest";
import { addComment, applyRules, cleanLabels, formatMinutes, logTime, parseMinutes, recordChanges, taskNotices } from "../../../../dist/features/task-details.js";

const workspace = () => ({ projects: [{ id: "p", rules: [{ when: "Done", action: "label", value: "shipped" }] }], tasks: [{ id: "t", project: "p", title: "Fix", status: "Not started", watchers: ["Ann"] }] });

describe("task details", () => {
  it("keeps labels short and unique", () => {
    expect(cleanLabels("bug, Bug ,ui,")).toEqual(["bug", "ui"]);
  });
  it("reads and writes times", () => {
    expect([parseMinutes("1h 30m"), parseMinutes("45m"), parseMinutes("2h"), parseMinutes("20"), parseMinutes("soon")]).toEqual([90, 45, 120, 20, 0]);
    expect(formatMinutes(90)).toBe("1h 30m");
  });
  it("runs rules and records what changed", () => {
    const w = workspace(), before = structuredClone(w.tasks);
    w.tasks[0].status = "Done";
    applyRules(w, before);
    recordChanges(w, before, "Bo");
    expect(w.tasks[0].labels).toEqual(["shipped"]);
    expect(w.projects[0].workActivity.map((a) => a.name)).toEqual(["moved this to Done", "changed the labels"]);
  });
  it("tells people about mentions and watched work, not their own", () => {
    const w = workspace();
    addComment(w, "t", "Bo", "can you look @Ann");
    logTime(w, "t", "Ann", "1h");
    expect(taskNotices(w, "Ann").map((n) => n.id.split(":")[0])).toEqual(["mention", "watch"]);
    expect(taskNotices(w, "Bo").length).toBe(0);
  });
});
