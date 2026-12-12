import { describe, expect, it } from "vitest";
import { addMembers, memberCount, projectMembers, removeAllMembers, removeMembers } from "./members.js";

const roster = ["Maya Chen", "Alex Morgan", "Sam Rivera", "Priya Patel", "Jordan Lee", "Noor Haddad"];
const team = () => ({ id: "p", owner: "You", members: ["You", "Maya Chen", "Sam Rivera"] });

describe("project member count", () => {
  it("starts exact for a team of 3", () => expect(memberCount(team())).toBe(3));

  it("adds Alex Morgan once and removes him again, repeatedly, without drift", () => {
    const project = team();
    for (let round = 0; round < 25; round++) {
      addMembers(project, ["Alex Morgan"]);
      expect(memberCount(project)).toBe(4);
      removeMembers(project, ["Alex Morgan"]);
      expect(memberCount(project)).toBe(3);
    }
  });

  it("never double counts duplicates or case variants", () => {
    const project = team();
    addMembers(project, ["Alex Morgan", "alex morgan", " Alex Morgan ", "Alex Morgan"]);
    addMembers(project, ["Alex Morgan"]);
    expect(memberCount(project)).toBe(4);
    expect(project.members.filter((name) => /alex/i.test(name))).toHaveLength(1);
  });

  it("dedupes object members by id before name", () => {
    const project = { owner: "You", members: [{ id: "u1", name: "Alex" }, { id: "u1", name: "Alexander" }] };
    expect(memberCount(project)).toBe(2);
    addMembers(project, [{ id: "u1", name: "A" }, { id: "u2", name: "Alex" }]);
    expect(memberCount(project)).toBe(3);
  });

  it("add-all then remove-all stays exact and keeps the owner", () => {
    const project = team();
    for (let round = 0; round < 10; round++) {
      addMembers(project, roster);
      addMembers(project, roster);
      expect(memberCount(project)).toBe(1 + roster.length);
      removeAllMembers(project);
      expect(memberCount(project)).toBe(1);
      expect(projectMembers(project)).toEqual(["You"]);
    }
  });

  it("repairs a stored list that already contains duplicates", () => {
    const project = { owner: "You", members: ["You", "You", "Maya Chen", "Maya Chen", "Sam Rivera", "sam rivera"] };
    expect(memberCount(project)).toBe(3);
    removeMembers(project, ["Maya Chen"]);
    expect(memberCount(project)).toBe(2);
  });

  it("cannot remove the owner", () => {
    const project = team();
    removeMembers(project, ["You"]);
    expect(memberCount(project)).toBe(3);
  });
});
