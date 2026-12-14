import test from "node:test";
import assert from "node:assert/strict";
import { toDay, fromDay, span, timelineRows, chartRange, ticks, shiftDates } from "../dist/features/timeline.js";

test("reads dates and spans", () => {
  assert.equal(fromDay(toDay("2026-03-01")), "2026-03-01");
  assert.equal(toDay("2026-02-30"), null);
  assert.equal(toDay(""), null);
  assert.equal(span({}), null);
  assert.deepEqual(span({ due: "2026-01-05" }), { from: toDay("2026-01-05"), to: toDay("2026-01-05") });
  assert.equal(span({ start: "2026-01-09", due: "2026-01-05" }).from, toDay("2026-01-05"));
});

test("groups items under epics and lists undated ones", () => {
  const { rows, undated } = timelineRows([{ id: "e", name: "Launch" }, { id: "empty" }], [
    { id: "loose", start: "2026-01-01" }, { id: "b", epic: "e", start: "2026-01-10", due: "2026-01-12" },
    { id: "a", epic: "e", due: "2026-01-02" }, { id: "none" },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ["epic:e", "a", "b", "loose"]);
  assert.deepEqual(rows[0].span, { from: toDay("2026-01-02"), to: toDay("2026-01-12") });
  assert.deepEqual(undated.map((t) => t.id), ["none"]);
});

test("moves and resizes without crossing the other end", () => {
  const item = { start: "2026-01-10", due: "2026-01-12" };
  assert.deepEqual(shiftDates(item, "move", 2), { start: "2026-01-12", due: "2026-01-14" });
  assert.deepEqual(shiftDates(item, "start", 9), { start: "2026-01-12", due: "2026-01-12" });
  assert.deepEqual(shiftDates(item, "end", -9), { start: "2026-01-10", due: "2026-01-10" });
  assert.equal(shiftDates({}, "move", 1), null);
});

test("chart range and axis", () => {
  const today = toDay("2026-01-15");
  const range = chartRange([], today);
  assert.equal(range.from, today - 7);
  assert.equal(range.days, 42);
  assert.ok(chartRange([{ from: today - 5000, to: today + 5000 }], today).days <= 365 * 3 + 1);
  assert.equal(ticks(range, "day").length, 42);
  assert.equal(ticks(range, "week").length, 6);
  assert.equal(ticks(range, "month").length, 1);
});

test("start dates survive the trip through account sync, and stay cleared", async () => {
  const { toNative, fromNative } = await import("../dist/features/cloud/workspace-adapter.js");
  const state = { projects: [{ id: "p", name: "P", members: ["You"] }], notes: [], sprints: [], messages: [], directs: [], profile: { displayName: "You" }, tasks: [{ id: "t", key: "BLT-1", title: "A", project: "p", status: "Not started", points: 1, start: "2026-01-02", due: "2026-01-05" }] };
  const sent = toNative(state);
  assert.equal(fromNative(sent, state).tasks[0].start, "2026-01-02");
  const cleared = { ...state, tasks: [{ ...state.tasks[0], start: "" }] };
  assert.equal(fromNative(toNative(cleared), cleared).tasks[0].start, "");
});
