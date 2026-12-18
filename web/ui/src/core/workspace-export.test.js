import { describe, it, expect } from "vitest";
import { buildWorkspaceExport } from "./workspace-export.js";

describe("buildWorkspaceExport", () => {
  const sample = {
    profile: { displayName: "Tan" },
    projects: [
      { id: "p1", name: "Alpha", vault: { items: [{ key: "SECRET" }] }, webVaultDevice: { id: "x" } },
      { id: "p2", name: "Beta" },
    ],
    tasks: [{ id: "t1", project: "p1", title: "Task 1" }, { id: "t2", project: "p2", title: "Task 2" }],
    sprints: [{ id: "s1", project: "p1", title: "Sprint 1" }],
    notes: [{ id: "n1", project: "p1", title: "Doc 1" }, { id: "n2", project: "", title: "Personal" }],
    messages: [
      { id: "m1", channel: "p1", body: "Visible" },
      { id: "m2", channel: "p1", body: "Hidden", hiddenForYou: true },
      { id: "m3", channel: "p2", body: "Other" },
    ],
  };

  it("strips encrypted vault data and hidden messages from full exports", () => {
    const out = buildWorkspaceExport(sample);
    expect(out.format).toBe("nox-archive-export-v1");
    expect(out.projects).toHaveLength(2);
    expect(out.projects[0].vault).toBeUndefined();
    expect(out.projects[0].webVaultDevice).toBeUndefined();
    expect(out.messages.map((m) => m.id)).toEqual(["m1", "m3"]);
    expect(out.notes.map((n) => n.id)).toEqual(["n1", "n2"]);
  });

  it("scopes cleanly to a single project when projectId is set", () => {
    const out = buildWorkspaceExport(sample, { projectId: "p1" });
    expect(out.projects.map((p) => p.id)).toEqual(["p1"]);
    expect(out.tasks.map((t) => t.id)).toEqual(["t1"]);
    expect(out.sprints.map((s) => s.id)).toEqual(["s1"]);
    expect(out.notes.map((n) => n.id)).toEqual(["n1"]);
    expect(out.messages.map((m) => m.id)).toEqual(["m1"]);
  });
});
