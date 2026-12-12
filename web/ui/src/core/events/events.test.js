import { describe, it, expect, beforeEach } from "vitest";
import { diffRepository, snapshotOf, addNotification, readNotifications, pageOf, clearNotifications, markAllRead, unreadCount } from "../../../../dist/features/notification-data.js";
import { newMessages } from "./messages.js";
import { sampleRepository } from "../../../../dist/features/github/github-data.js";
import { useNotifications } from "../notifications.js";
import { startEventWatchers } from "./index.js";

const ctx = { projectId: "p1", projectName: "Site", me: ["you"] };
const commit = (sha, date, login = "maya") => ({ sha, message: "Fix " + sha, author: { login, name: login }, date, parents: [] });
const repo = (over = {}) => ({ commits: [commit("a", 1000)], pulls: [{ number: 1, title: "PR", state: "open", author: "alex", updated: 2000 }], issues: [{ number: 5, title: "Bug", state: "open", author: "sam", updated: 2000 }], ...over });
beforeEach(() => { localStorage.clear(); useNotifications.setState({ items: [], visible: 20, toasts: [] }); });

describe("repository diff", () => {
  it("first sight records a snapshot and notifies nothing, even with 400 commits", () => {
    const { events, snapshot } = diffRepository(null, sampleRepository(), ctx);
    expect(events).toEqual([]); expect(snapshot.commits.length).toBeGreaterThan(300);
  });
  it("reports new commits, PRs and issues, and state changes", () => {
    const first = snapshotOf(repo(), 500);
    const next = repo({ commits: [commit("a", 1000), commit("b", 3000)], pulls: [{ number: 1, title: "PR", state: "merged", author: "alex", updated: 3000 }, { number: 2, title: "New", state: "open", author: "alex", updated: 3000 }], issues: [{ number: 5, title: "Bug", state: "closed", author: "sam", updated: 3000 }, { number: 6, title: "Other", state: "open", author: "sam", updated: 3000 }] });
    const { events } = diffRepository(first, next, ctx);
    expect(events.map((e) => [e.kind, e.title])).toEqual([["commit", "maya pushed a commit"], ["pull-request", "Pull request #1 merged"], ["pull-request", "Pull request #2 opened"], ["resolved", "Issue #5 resolved"], ["issue", "Issue #6 opened"]]);
    expect(events.every((e) => e.href.startsWith("/project/p1/development/"))).toBe(true);
  });
  it("ignores events older than the first visit and unchanged data", () => {
    const first = snapshotOf(repo(), 5000);
    expect(diffRepository(first, repo({ commits: [commit("a", 1000), commit("old", 4000)] }), ctx).events).toEqual([]);
    expect(diffRepository(first, repo(), ctx).events).toEqual([]);
  });
  it("flags the signed-in user's own changes as mine", () => {
    const first = snapshotOf(repo(), 500), { events } = diffRepository(first, repo({ commits: [commit("a", 1000), commit("b", 3000, "tanmay")] }), { ...ctx, me: ["tanmay"] });
    expect(events[0].mine).toBe(true);
  });
});

describe("feed", () => {
  it("dedupes by event id across reloads", () => {
    expect(addNotification({ id: "x", title: "t" })).toBeTruthy(); expect(addNotification({ id: "x", title: "t" })).toBeNull();
    clearNotifications(); expect(addNotification({ id: "x", title: "t" })).toBeNull(); expect(readNotifications()).toHaveLength(0);
  });
  it("pages by 20, newest first, then loads more and clears", () => {
    for (let i = 0; i < 45; i++) addNotification({ id: "e" + i, title: "n" + i, at: i });
    const a = pageOf(readNotifications(), 20); expect(a.shown).toHaveLength(20); expect(a.shown[0].title).toBe("n44"); expect(a.left).toBe(25);
    expect(pageOf(readNotifications(), 40).left).toBe(5);
    useNotifications.getState().clear(); expect(readNotifications()).toHaveLength(0); expect(useNotifications.getState().items).toHaveLength(0);
  });
  it("caps storage at 500 and marks read", () => {
    for (let i = 0; i < 520; i++) addNotification({ id: "e" + i, title: "n", at: i });
    expect(readNotifications()).toHaveLength(500); expect(unreadCount()).toBe(500); markAllRead(); expect(unreadCount()).toBe(0);
  });
});

describe("messages", () => {
  const m = (id, sender = "Maya", extra = {}) => ({ id, channel: "p1", sender, body: "hello " + id, ...extra });
  it("records existing messages on first sight, then announces only others' new ones", () => {
    const { entry, fresh } = newMessages([m("1"), m("2")], null, 100); expect(fresh).toEqual([]);
    const next = newMessages([m("1"), m("2"), m("3"), m("4", "You")], entry, 200); expect(next.fresh.map((x) => x.id)).toEqual(["3"]);
    expect(newMessages([m("1"), m("2"), m("3"), m("4", "You")], next.entry, 300).fresh).toEqual([]);
  });
  it("truncates the preview to 140 characters and links to the chat", () => {
    const events = []; let ws = { messages: [m("1")], projects: [] }; const ls = [];
    const stop = startEventWatchers({ getWorkspace: () => ws, subscribe: (l) => (ls.push(l), () => {}), notify: (e) => events.push(e) });
    ws = { ...ws, messages: [...ws.messages, m("2", "Alex", { body: "x".repeat(300) })] }; ls.forEach((l) => l()); stop();
    expect(events).toHaveLength(1); expect(events[0].title).toBe("Alex"); expect(events[0].body).toHaveLength(140); expect(events[0].href).toBe("/chats/p1/2");
  });
});

describe("toasts", () => {
  it("only others' events pop up, max three", () => {
    const s = useNotifications.getState(); s.push({ title: "mine", mine: true });
    for (let i = 0; i < 5; i++) s.push({ title: "t" + i });
    expect(useNotifications.getState().toasts.map((t) => t.title)).toEqual(["t2", "t3", "t4"]);
    expect(useNotifications.getState().unread()).toBe(5);
  });
});
