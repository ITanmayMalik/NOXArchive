import { describe, it, expect } from "vitest";
import { collectActivity, activityActors } from "./activity-feed.js";

describe("collectActivity", () => {
  const state = {
    profile: { displayName: "Tan" },
    projects: [{ id: "p1", name: "Main", workActivity: [{ id: "a1", actor: "Maya", name: "created a task", at: 200 }] }],
    activity: [
      { id: "ev1", kind: "project", projectId: "p1", subjectId: "p1", actor: "You", title: "Project created", at: 100 },
      { id: "ev2", kind: "project", projectId: "other-project", subjectId: "other-project", actor: "Stranger", title: "Secret", at: 500 },
    ],
    tasks: [{ id: "t1", project: "p1", title: "Build UI", key: "BLT-1", issueComments: [{ id: "c1", author: "Sam", name: "Looks good", at: 300 }] }],
    notes: [],
    messages: [{ id: "m1", channel: "p1", sender: "Maya", body: "Hey @tan check this", createdAt: "2026-12-17T10:00:00.000Z" }],
  };

  it("excludes events from projects the user does not belong to", () => {
    const items = collectActivity(state);
    expect(items.some((i) => i.projectId === "other-project")).toBe(false);
    expect(items.map((i) => i.kind)).toContain("comment");
    expect(items.map((i) => i.kind)).toContain("mention");
  });

  it("filters by actor and collects sorted unique actors", () => {
    const all = collectActivity(state);
    expect(activityActors(all)).toEqual(["Maya", "Sam", "You"]);
    expect(collectActivity(state, { actor: "Sam" }).map((i) => i.id)).toEqual(["tc:c1"]);
  });
});
