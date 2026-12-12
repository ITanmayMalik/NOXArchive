import { describe, it, expect, beforeEach } from "vitest";
import { useNotifications } from "./notifications.js";
beforeEach(() => { localStorage.clear(); useNotifications.setState({ items: [], visible: 20, toasts: [] }); });
describe("notifications", () => {
  it("pops up only for other people's changes", () => { const s = useNotifications.getState(); s.push({ title: "Mine", mine: true }); s.push({ title: "Theirs" }); expect(useNotifications.getState().toasts).toHaveLength(1); expect(useNotifications.getState().items).toHaveLength(2); });
  it("pages by 20 and clears", () => { for (let i = 0; i < 45; i++) useNotifications.getState().push({ title: "n" + i }); const s = useNotifications.getState(); expect(s.visible).toBe(20); s.loadMore(); expect(useNotifications.getState().visible).toBe(40); s.clear(); expect(useNotifications.getState().items).toHaveLength(0); });
  it("truncates long text", () => { useNotifications.getState().push({ title: "x".repeat(500) }); expect(useNotifications.getState().items[0].title.length).toBe(140); });
});
