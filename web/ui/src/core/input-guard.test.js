import { describe, it, expect, beforeEach } from "vitest";
import { startInputGuard } from "./input-guard.js";
beforeEach(() => { document.body.innerHTML = ""; });
describe("input guard", () => {
  it("caps fields without a limit and keeps explicit limits", async () => {
    startInputGuard();
    document.body.innerHTML = '<input id="a" type="text"><input id="b" type="email"><input id="c" maxlength="10"><textarea id="d"></textarea><input id="e" type="checkbox">';
    await new Promise((r) => setTimeout(r));
    expect(document.getElementById("a").maxLength).toBe(200);
    expect(document.getElementById("b").maxLength).toBe(254);
    expect(document.getElementById("c").maxLength).toBe(10);
    expect(document.getElementById("d").maxLength).toBe(5000);
    expect(document.getElementById("e").hasAttribute("maxlength")).toBe(false);
  });
  it("strips control characters but keeps newlines in textareas", () => {
    document.body.innerHTML = '<textarea id="t"></textarea>'; const t = document.getElementById("t");
    t.value = "a\u0000b\u0007c\nd"; t.dispatchEvent(new Event("input", { bubbles: true }));
    expect(t.value).toBe("abc\nd");
  });
});
