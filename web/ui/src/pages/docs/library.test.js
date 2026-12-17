import { describe, expect, it } from "vitest";
import { addFolder, isSharedWithYou, listFolders, moveFolder, sortDocuments, timeAgo } from "./library.js";

const state = () => ({
  profile: { displayName: "Sam" },
  projects: [{ id: "p", name: "Apollo" }],
  notes: [
    { id: "a", project: "", folder: "Trips/2027", author: "Sam" },
    { id: "b", project: "p", folder: "Trips", author: "Alex" },
  ],
});

describe("document folders", () => {
  it("keeps the same name apart in personal and project docs", () => {
    expect(listFolders(state()).map((f) => [f.project, f.path, f.count])).toEqual([["", "Trips/2027", 1], ["", "Trips", 1], ["p", "Trips", 1]]);
  });
  it("renames and removes without touching the other scope or losing documents", () => {
    const d = state();
    addFolder(d, "", "Trips/Empty");
    moveFolder(d, "", "Trips", "Travel");
    expect(d.notes.map((n) => n.folder)).toEqual(["Travel/2027", "Trips"]);
    expect(d.docFolders).toEqual(["Travel/Empty"]);
    moveFolder(d, "", "Travel", "");
    expect(d.notes[0].folder).toBe("2027");
    expect(d.notes).toHaveLength(2);
  });
  it("knows what was shared, sorts by name and words the time", () => {
    const d = state();
    expect(d.notes.map((n) => isSharedWithYou(d, n))).toEqual([false, true]);
    expect(sortDocuments([{ title: "b" }, { title: "a" }], "name").map((n) => n.title)).toEqual(["a", "b"]);
    expect(timeAgo(1000, 1000 + 5 * 60000)).toBe("5 min ago");
  });
});
