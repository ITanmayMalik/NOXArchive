import { describe, it, expect } from "vitest";
import { diffBooks, applySteps, createLog, packBook, unpackBook, unpackShared, contentMark, PART } from "./ops.js";
import { emptyData, setCells, setFormat, insertRows, deleteRows, insertCols, deleteCols, sortByColumn, followShifts, followRename, toNote } from "../model.js";
import { toWorkbook } from "../workbook.js";

const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));
const start = () => [{ id: "first", name: "Sales", data: fill([["Who", "Sold"], ["Ann", "3"], ["Bo", "5"]]) }, { id: "b", name: "Sum", data: fill([["=Sales!B2+Sales!B3"]]) }];
const stored = (book) => toWorkbook(book);
const on = (book, id, fn) => book.map((t) => (t.id === id ? { ...t, data: fn(t.data) } : t));

describe("turning an edit into steps and back", () => {
  const roundTrip = (edit) => { const before = start(), after = edit(before), steps = diffBooks(before, after); expect(stored(applySteps(before, JSON.parse(JSON.stringify(steps))))).toEqual(stored(after)); return steps; };
  it("cells, formats and settings", () => {
    const steps = roundTrip((b) => on(b, "first", (d) => ({ ...setFormat(setCells(d, [{ r: 4, c: 3, v: "x" }]), { r1: 1, c1: 1, r2: 2, c2: 1 }, { b: true }), widths: { 0: 200 }, hidRows: [2], frozenRows: 1, frozen: true })));
    expect(steps.map((s) => s.k)).toContain("fmt");
  });
  it("sends an insert as an insert, and moves other tabs' references with it", () => {
    const steps = roundTrip((b) => b.map((t) => ({ ...t, data: followShifts(t.id === "first" ? insertRows(t.data, 1, 2) : t.data, "Sales", [["r", 1, 2]]) })));
    expect(steps).toEqual([{ k: "shape", tab: "first", axis: "r", at: 1, n: 2 }]);
    roundTrip((b) => on(b, "first", (d) => deleteCols(insertCols(d, 0, 1), 2, 1)));
  });
  it("tabs added, renamed, moved and removed", () => {
    roundTrip((b) => [...b, { id: "c", name: "New", data: fill([["1"]]) }]);
    roundTrip((b) => [b[1], b[0]]);
    roundTrip((b) => [b[0]]);
    roundTrip((b) => on(b, "b", (d) => followRename(d, "Sales", "Shop")).map((t) => (t.id === "first" ? { ...t, name: "Shop" } : t)));
  });
  it("cuts a large paste into small changes", () => {
    const steps = roundTrip((b) => on(b, "first", (d) => setCells(d, Array.from({ length: 1300 }, (_, r) => ({ r, c: 0, v: "v" })))));
    expect(steps.filter((s) => s.k === "cells").length).toBe(3);
  });
});

describe("two people at once", () => {
  /** A client that edits from what it can see, then receives everything in the server's order. */
  const client = (name) => {
    const log = createLog(start()); let n = 0, view = log.book();
    // What a person sees is the confirmed book with their own unsent changes on top.
    return { log, edit: (fn) => { const before = view; view = fn(before); return { id: `${name}${n++}`, client: name, seen: log.last(), steps: diffBooks(before, view) }; }, receive: (entry) => log.push(JSON.parse(JSON.stringify(entry))) };
  };
  it("ends the same for both, with each edit still on its own row", () => {
    const ann = client("ann"), bob = client("bob");
    const insert = ann.edit((b) => on(b, "first", (d) => insertRows(d, 1)));
    const type = bob.edit((b) => on(b, "first", (d) => setCells(d, [{ r: 2, c: 1, v: "50" }])));
    const sort = bob.edit((b) => on(b, "first", (d) => sortByColumn(d, 1, "desc", { from: 1, to: 2 })));
    for (const entry of [insert, type, sort]) for (const who of [ann, bob]) who.receive(entry);
    expect(stored(ann.log.book())).toEqual(stored(bob.log.book()));
    const rows = ann.log.book()[0].data.rows.map((r) => r.join("|"));
    expect(rows.join()).toContain("50"); // Bo's new number followed Bo down past the inserted row
  });
  it("drops an edit to a row that the other person deleted, and ignores a change seen twice", () => {
    const ann = client("ann"), bob = client("bob");
    const gone = ann.edit((b) => on(b, "first", (d) => deleteRows(d, 1)));
    const type = bob.edit((b) => on(b, "first", (d) => setCells(d, [{ r: 1, c: 1, v: "9" }])));
    for (const who of [ann, bob]) { who.receive(gone); who.receive(type); who.receive(type); }
    expect(stored(ann.log.book())).toEqual(stored(bob.log.book()));
    expect(ann.log.book()[0].data.rows[1][1]).toBe("5");
  });
});

describe("folding old changes into the starting copy", () => {
  it("re-aims a late change the same way for someone who joined afterwards", () => {
    const s = start();
    const type = { id: "t", client: "bob", seen: "", steps: diffBooks(s, on(s, "first", (d) => setCells(d, [{ r: 2, c: 1, v: "50" }]))) };
    const insert = { id: "i", client: "ann", seen: "", steps: diffBooks(s, on(s, "first", (d) => insertRows(d, 1))) };
    const whole = createLog(start()), early = createLog(start());
    whole.push(insert); early.push(insert);
    const saved = unpackShared(packBook(early.book(), early.trail())), late = createLog(saved.book, saved.trail);
    whole.push(type); late.push(type);
    expect(late.has("i")).toBe(true);
    expect(contentMark(stored(late.book()))).toBe(contentMark(stored(whole.book())));
    expect(late.book()[0].data.rows[3][1]).toBe("50");
  });
});

describe("the starting copy", () => {
  it("survives being cut into parts, and notices a change", () => {
    const big = on(start(), "first", (d) => setCells(d, Array.from({ length: 4000 }, (_, r) => ({ r, c: 2, v: "abcdefghij".repeat(3) }))));
    const parts = packBook(big);
    expect(parts.length).toBeGreaterThan(1);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(PART);
    expect(contentMark(stored(unpackBook(parts)))).toBe(contentMark(stored(big)));
    expect(unpackBook(parts)[0].data.rows).toEqual(big[0].data.rows);
    expect(contentMark(stored(big))).not.toBe(contentMark(stored(start())));
    expect(contentMark(stored(start()))).toBe(contentMark(JSON.parse(JSON.stringify(stored(start())))));
  });
});
