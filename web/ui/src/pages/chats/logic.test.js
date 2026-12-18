import { describe, it, expect } from "vitest";
import { toggleId, pruneSelection, hideMessages, selectionLabel, swipeOffset, swipeTriggers, canSwipeReply, windowStart, linkParts, markParts, projectDocRefs, messageParts, docMentionQuery, filterProjectDocs } from "./logic.js";
const msgs = [{ id: "a" }, { id: "b" }, { id: "c" }];
describe("selection", () => {
  it("toggles ids immutably", () => {
    const a = ["x"]; expect(toggleId(a, "y")).toEqual(["x", "y"]); expect(toggleId(["x", "y"], "x")).toEqual(["y"]); expect(a).toEqual(["x"]);
  });
  it("prunes ids that vanished", () => expect(pruneSelection(["a", "z"], msgs)).toEqual(["a"]));
  it("bulk-hides only selected messages", () => {
    const out = hideMessages(msgs, ["a", "c"]);
    expect(out.map((m) => !!m.hiddenForYou)).toEqual([true, false, true]); expect(msgs[0].hiddenForYou).toBeUndefined();
  });
  it("labels the count", () => expect(selectionLabel(3)).toBe("3 selected"));
});
describe("swipe", () => {
  it("clamps to rightward travel", () => { expect(swipeOffset(-20)).toBe(0); expect(swipeOffset(500)).toBe(96); });
  it("triggers at 64px", () => { expect(swipeTriggers(63)).toBe(false); expect(swipeTriggers(64)).toBe(true); });
  it("blocks unsent messages", () => { expect(canSwipeReply({ id: "a" })).toBe(true); expect(canSwipeReply({ id: "a", unsentAt: "t" })).toBe(false); });
});
describe("windowing and text", () => {
  it("windows only above 200", () => { expect(windowStart(150)).toBe(0); expect(windowStart(500)).toBe(300); });
  it("only links http(s)", () => {
    expect(linkParts("see https://a.com/x. ok javascript:alert(1)").filter((p) => p.href).map((p) => p.href)).toEqual(["https://a.com/x"]);
  });
  it("marks literal matches", () => expect(markParts("a.b A.B", "a.b")).toEqual(["", "a.b", " ", "A.B", ""]));
});
describe("project document links", () => {
  const notes = [
    { id: "n1", project: "p1", folder: "test", title: "Document 1" },
    { id: "n2", project: "p1", folder: "", title: "Document 10" },
    { id: "n3", project: "p1", folder: "Finance", title: "Budget", kind: "sheet" },
    { id: "other", project: "p2", folder: "", title: "Secret Doc" },
  ];
  const p1Docs = projectDocRefs(notes, "p1");
  it("scopes doc descriptors strictly to the active project", () => {
    expect(p1Docs.map((d) => d.id)).toEqual(["n1", "n2", "n3"]);
  });
  it("embeds #Document 1, /test/Document 1, and sheets with /docs links while ignoring other projects and unmatched hashtags", () => {
    const parts = messageParts("Please refer to #Document 1, #test/Document 1, /Budget, #Secret Doc, and #general.", p1Docs);
    const embeds = parts.filter((p) => p.doc);
    expect(embeds.map((p) => [p.doc.title, p.doc.href])).toEqual([
      ["Document 1", "/docs?note=n1"],
      ["Document 1", "/docs?note=n1"],
      ["Budget", "/docs?sheet=n3"],
    ]);
  });
  it("matches longest title first and keeps URL fragments intact", () => {
    const parts = messageParts("See #Document 10 and https://noxarchive.ca/#Budget", p1Docs);
    expect(parts.find((p) => p.doc)?.doc.id).toBe("n2");
    expect(parts.find((p) => p.href)?.href).toBe("https://noxarchive.ca/#Budget");
  });
  it("detects and filters # and / mention queries with spaces cleanly", () => {
    const m = docMentionQuery("Please refer to #Docu", 21);
    expect(m).toEqual({ trigger: "#", start: 16, end: 21, query: "Docu" });
    expect(filterProjectDocs(p1Docs, m.query).map((d) => d.id)).toEqual(["n1", "n2"]);
    expect(filterProjectDocs(p1Docs, "Document 1 ")).toEqual([]);
    expect(docMentionQuery("1/2 is half", 3)).toBeNull();
  });
});
