import { describe, it, expect } from "vitest";
import { toggleId, pruneSelection, hideMessages, selectionLabel, swipeOffset, swipeTriggers, canSwipeReply, windowStart, linkParts, markParts } from "./logic.js";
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
