import { describe, it, expect } from "vitest";
import { emptyData, setCells, insertRows, deleteRows, insertCols, deleteCols, clearRange, findCells, sortByColumn, deleteShownRows, pasteText } from "./model.js";
import { fromWorkbook, toWorkbook, newTab, uniqueName } from "./workbook.js";
import { hiddenRows, rowOrder, columnValues } from "./filter.js";
import { createEvaluator } from "./formula.js";
import { documentBytes } from "../docs/storage-limits.js";

const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));
const table = [["Fruit", "Sold"], ["Apple", "3"], ["Pear", "5"], ["Apple", "7"], ["", "1"]];
const filtered = () => ({ ...fill(table), filter: { r1: 0, c1: 0, r2: 4, c2: 1, hide: { 0: ["Apple", ""] } } });

describe("tabs", () => {
  it("opens a one-tab sheet saved before tabs existed", () => {
    const tabs = fromWorkbook({ rows: [["a"]], sheet: { v: 1 } });
    expect(tabs.map((t) => t.name)).toEqual(["Sheet1"]);
    expect(toWorkbook(tabs).sheet.tabs).toBeUndefined();
  });
  it("keeps the first tab where it was and round-trips the rest", () => {
    const first = fromWorkbook({ rows: [["a"]], sheet: { v: 1, later: { x: 1 } } });
    const saved = toWorkbook([...first, newTab(first, filtered(), "Sales")]);
    expect(saved.rows).toEqual([["a"]]);
    expect(saved.sheet.later).toEqual({ x: 1 });
    const back = fromWorkbook(saved);
    expect(back.map((t) => t.name)).toEqual(["Sheet1", "Sales"]);
    expect(back[1].data.filter.hide).toEqual({ 0: ["Apple", ""] });
    expect(documentBytes({ kind: "sheet", ...saved })).toBeGreaterThan(documentBytes({ kind: "sheet", rows: saved.rows }));
  });
  it("never repeats a name", () => {
    const tabs = [{ id: "a", name: "Sheet1" }];
    expect(uniqueName(tabs, "sheet1")).toBe("sheet1 2");
    expect(uniqueName(tabs, "")).toBe("Sheet2");
    expect(uniqueName(tabs, "Sheet1", "a")).toBe("Sheet1");
  });
});

describe("filters", () => {
  const data = filtered(), ev = createEvaluator(data.rows);
  it("hides switched-off values, blanks included, and keeps the header", () => {
    expect(hiddenRows(data, ev)).toEqual([1, 3, 4]);
    expect(columnValues(data, ev, 0)).toEqual(["Apple", "Pear", ""]);
  });
  it("maps screen positions to rows", () => {
    const order = rowOrder(10, [1, 3, 4]);
    expect(order.count).toBe(7);
    expect([0, 1, 2, 3].map(order.at)).toEqual([0, 2, 5, 6]);
    expect([0, 2, 5].map(order.index)).toEqual([0, 1, 2]);
    expect(order.step(2, 1)).toBe(5);
    expect(order.step(2, -5)).toBe(0);
    expect(order.isHidden(3)).toBe(true);
  });
  it("leaves hidden rows alone when clearing, finding and sorting inside the range", () => {
    expect(clearRange(data, { r1: 1, c1: 1, r2: 4, c2: 1 }, [1, 3, 4]).rows.map((r) => r[1])).toEqual(["Sold", "3", "", "7", "1"]);
    expect(findCells(data, "apple", [1])).toEqual([{ r: 3, c: 0 }]);
    expect(sortByColumn(data, 1, "desc", { from: 1, to: 3 }).rows.map((r) => r[1])).toEqual(["Sold", "7", "5", "3", "1"]);
  });
  it("never deletes or pastes over a row it is hiding", () => {
    expect(deleteShownRows(data, 1, 3, [1, 3, 4]).rows.map((r) => r[1])).toEqual(["Sold", "3", "7", "1"]);
    const pasted = pasteText(data, 0, 1, "a\nb\nc", [1]);
    expect(pasted.data.rows.map((r) => r[1])).toEqual(["a", "3", "b", "c", "1"]);
    expect(pasted.range.r2).toBe(3);
  });
  it("moves with rows and columns, and goes when its header goes", () => {
    expect(insertRows(data, 0, 2).filter).toMatchObject({ r1: 2, r2: 6 });
    expect(deleteRows(data, 2, 1).filter).toMatchObject({ r1: 0, r2: 3 });
    expect(deleteRows(data, 0, 1).filter).toBeNull();
    expect(insertCols(data, 0, 1).filter).toMatchObject({ c1: 1, c2: 2, hide: { 1: ["Apple", ""] } });
    expect(deleteCols(data, 0, 1).filter).toMatchObject({ c1: 0, c2: 0, hide: {} });
    expect(deleteCols(data, 0, 2).filter).toBeNull();
  });
});
