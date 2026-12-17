import { describe, it, expect } from "vitest";
import { createEvaluator, displayText } from "./formula.js";
import { emptyData, setCells, setFormat, insertRows, deleteRows, mergeRange, removeDuplicates, splitColumn, fillRange, sortByColumn, fromNote, toNote } from "./model.js";
import { ruleStyler } from "./rules.js";
import { hiddenRows } from "./filter.js";

const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));
const column = (data, c) => data.rows.map((r) => r[c] ?? "");
const table = [["Who", "Fruit", "Sold"], ["Ann", "Apple", "3"], ["Bo", "Pear", "5"], ["Ann", "Apple", "7"]];
const run = (formula, rows = table) => { const d = fill([...rows, [formula]]); return { ev: createEvaluator(d.rows), at: d.rows.length - 1 }; };
const grid = (formula, h, w) => { const { ev, at } = run(formula); return Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => { const v = ev.value(at + i, j); return v?.code ?? v; })); };

describe("formulas that fill several cells", () => {
  it("filters, sorts, and keeps unique rows", () => {
    expect(grid('=FILTER(A2:C4,C2:C4>4)', 2, 3)).toEqual([["Bo", "Pear", 5], ["Ann", "Apple", 7]]);
    expect(grid('=UNIQUE(B2:B4)', 2, 1)).toEqual([["Apple"], ["Pear"]]);
    expect(grid('=SORT(A2:C4,3,FALSE)', 3, 1)).toEqual([["Ann"], ["Bo"], ["Ann"]]);
  });
  it("summarises a table like a pivot table", () => {
    expect(grid('=PIVOT(A1:C4,1,3,"SUM")', 4, 2)).toEqual([["Who", "SUM of Sold"], ["Ann", 10], ["Bo", 5], ["Total", 15]]);
    expect(grid('=PIVOT(A1:C4,2,3,"COUNT",1)', 3, 4)).toEqual([["Fruit", "Ann", "Bo", "Total"], ["Apple", 2, "", 2], ["Pear", "", 1, 1]]);
  });
  it("lets other cells read what was filled, and says #SPILL! when something is in the way", () => {
    const d = fill([["=SEQUENCE(3)"], [""], [""], ["=SUM(A1:A3)"]]);
    expect(createEvaluator(d.rows).value(3, 0)).toBe(6);
    expect(createEvaluator(fill([["=SEQUENCE(3)"], ["x"]]).rows).value(0, 0).code).toBe("#SPILL!");
  });
  it("formats text and dates", () => {
    expect(run('=TEXT(1234.5,"$#,##0.00")').ev.value(4, 0)).toBe("$1,234.50");
    expect(run('=TEXT("2026-03-05","mmm d, yyyy")').ev.value(4, 0)).toBe("Mar 5, 2026");
    expect(displayText("2026-03-05", "mdy")).toBe("3/5/2026");
    expect(displayText(2.5, "cur", 0)).toBe("$3");
  });
  it("reads named ranges", () => {
    const d = fill([["2", "=SUM(Sales)"], ["3"]]);
    const ev = createEvaluator(d.rows, { self: 0, sheets: [{ name: "S", rows: d.rows, names: [{ name: "Sales", r1: 0, c1: 0, r2: 1, c2: 0 }] }] });
    expect(ev.value(0, 1)).toBe(5);
  });
});

describe("sheet tools", () => {
  it("moves rules, merges, names, frozen and hidden rows with the cells", () => {
    const d = { ...fill(table), rules: [{ id: "a", r1: 1, c1: 2, r2: 3, c2: 2, op: "gt", a: "4", b: "", color: "green" }], merges: [{ r1: 1, c1: 0, r2: 2, c2: 0 }], names: [{ name: "N", r1: 1, c1: 2, r2: 3, c2: 2 }], hidRows: [2], frozenRows: 1 };
    const down = insertRows(d, 0, 2);
    expect(down.rules[0]).toMatchObject({ r1: 3, r2: 5 });
    expect(down.merges[0]).toMatchObject({ r1: 3, r2: 4 });
    expect(down.names[0]).toMatchObject({ r1: 3, r2: 5 });
    expect(down).toMatchObject({ hidRows: [4], frozenRows: 3 });
    const up = deleteRows(d, 2, 1);
    expect(up.rules[0]).toMatchObject({ r1: 1, r2: 2 });
    expect(up.merges).toEqual([]);
    expect(up.hidRows).toEqual([]);
  });
  it("saves and reloads the new settings, and drops bad ones", () => {
    const d = setFormat({ ...fill(table), merges: [{ r1: 0, c1: 0, r2: 0, c2: 1 }], hidCols: [2], frozenCols: 1 }, { r1: 1, c1: 1, r2: 1, c2: 1 }, { d: 3, dv: ["Apple", "Pear"], note: "check", w: true, ck: true, n: "eur" });
    const back = fromNote(toNote(d));
    expect(back.fmt["1,1"]).toEqual({ w: 1, ck: 1, d: 3, dv: ["Apple", "Pear"], note: "check", n: "eur" });
    expect(back).toMatchObject({ merges: d.merges, hidCols: [2], frozenCols: 1, frozenRows: 0, frozen: false });
    expect(fromNote({ rows: [], sheet: { frozen: true } }).frozenRows).toBe(1);
    expect(fromNote({ rows: [], sheet: { frozenRows: 3, frozen: false } }).frozenRows).toBe(0);
    expect(hiddenRows({ ...d, hidRows: [3] }, createEvaluator(d.rows))).toEqual([3]);
  });
  it("colours cells by their values", () => {
    const d = { ...fill(table), rules: [{ id: "a", r1: 1, c1: 2, r2: 3, c2: 2, op: "gt", a: "4", b: "", color: "green" }, { id: "b", r1: 1, c1: 1, r2: 3, c2: 1, op: "dup", a: "", b: "", color: "red" }] };
    const style = ruleStyler(d, createEvaluator(d.rows));
    expect([style(1, 2, 3), style(2, 2, 5), style(1, 1, "Apple"), style(2, 1, "Pear")]).toEqual([null, { cls: "bg-green" }, { cls: "bg-red" }, null]);
  });
  it("merges, removes duplicates, splits and fills series", () => {
    expect(mergeRange(fill(table), { r1: 0, c1: 0, r2: 1, c2: 0 }).rows.slice(0, 2).map((r) => r[0])).toEqual(["Who", ""]);
    const dup = removeDuplicates(fill([["a"], ["b"], ["A"], ["c"]]), { r1: 0, c1: 0, r2: 3, c2: 0 });
    expect([dup.removed, column(dup.data, 0)]).toEqual([1, ["a", "b", "c", ""]]);
    expect(splitColumn(fill([["x, y"], ["z, w"]]), { r1: 0, c1: 0, r2: 1, c2: 0 }).rows).toEqual([["x", "y"], ["z", "w"]]);
    const down = (values) => column(fillRange(fill(values.map((v) => [v])), { r1: 0, c1: 0, r2: values.length - 1, c2: 0 }, { r1: 0, c1: 0, r2: values.length + 1, c2: 0 }), 0).slice(values.length);
    expect(down(["Mon"])).toEqual(["Tue", "Wed"]);
    expect(down(["November", "December"])).toEqual(["January", "February"]);
    expect(down(["2026-02-27", "2026-02-28"])).toEqual(["2026-03-01", "2026-03-02"]);
    expect(down(["Item 1"])).toEqual(["Item 2", "Item 3"]);
  });
  it("will not sort through a merged cell", () => {
    const d = mergeRange(fill(table), { r1: 1, c1: 0, r2: 2, c2: 0 });
    expect(sortByColumn(d, 2, "desc", { from: 1, to: 3 })).toBe(d);
  });
});
