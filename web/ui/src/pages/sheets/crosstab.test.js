import { describe, it, expect } from "vitest";
import { createEvaluator, rewriteRefs, renameSheetRefs, shiftRefs } from "./formula.js";
import { emptyData, setCells, insertRows, followShifts, followRename } from "./model.js";
import { createSheetStore } from "./store.js";
import { suggestions, canPoint } from "./autocomplete.js";

const book = (self, sheets) => createEvaluator(sheets[self].rows, { sheets, self });
const sales = { name: "Sales", rows: [["3", "=A1*2"], ["5", "=A2*2"]] };
const sheets = (formula) => [{ name: "Sheet1", rows: [[formula, "10"]] }, sales, { name: "My 'data'", rows: [["=Sheet1!B1+Sales!B2"]] }];
const value = (formula) => { const v = book(0, sheets(formula)).value(0, 0); return v?.code ?? v; };

describe("formulas across tabs", () => {
  it("reads cells and ranges from another tab", () => {
    expect(value("=Sales!A2")).toBe(5);
    expect(value("=sales!B1+B1")).toBe(16);
    expect(value("=SUM(Sales!A1:B2)")).toBe(24);
    expect(value("=VLOOKUP(5,Sales!A1:B2,2,FALSE)")).toBe(10);
    expect(value("='My ''data'''!A1")).toBe(20);
    expect(value("=Sheet1!B1")).toBe(10);
  });
  it("gives #REF! for a tab that is not there and for loops between tabs", () => {
    expect(value("=Nope!A1")).toBe("#REF!");
    expect(value("='My ''data'''!A1+0")).toBe(20);
    const loop = [{ name: "A", rows: [["=B!A1"]] }, { name: "B", rows: [["=A!A1"]] }];
    expect(book(0, loop).value(0, 0).code).toBe("#REF!");
  });
  it("shifts only the references meant for the tab that changed", () => {
    const down = (r, c) => [r + 1, c];
    expect(rewriteRefs("=A1+Sales!A1", down)).toBe("=A2+Sales!A1");
    expect(rewriteRefs("=A1+Sales!A1:B2&\"Sales!A1\"", down, "sales")).toBe("=A1+Sales!A2:B3&\"Sales!A1\"");
    expect(shiftRefs("=Sales!A1+'My tab'!$B$1", 1, 0)).toBe("=Sales!A2+'My tab'!$B$1");
    expect(renameSheetRefs("=Sales!A1+Other!A1", "Sales", "Q1 totals")).toBe("='Q1 totals'!A1+Other!A1");
    const other = setCells(emptyData(), [{ r: 0, c: 0, v: "=Sales!A3+A3" }]);
    expect(followShifts(other, "Sales", [["r", 0, 2]]).rows[0][0]).toBe("=Sales!A5+A3");
    expect(followShifts(other, "Sales", [["r", 2, -1]]).rows[0][0]).toBe("=Sales!A0+A3");
    expect(followRename(other, "Sales", "Money").rows[0][0]).toBe("=Money!A3+A3");
    expect(insertRows(other, 0, 1).rows[1][0]).toBe("=Sales!A3+A4");
  });
  it("recalculates when another tab changes, and undo takes other tabs with it", () => {
    const a = createSheetStore(setCells(emptyData(), [{ r: 0, c: 0, v: "1" }])), b = createSheetStore(setCells(emptyData(), [{ r: 0, c: 0, v: "=A!A1*10" }]));
    const tabs = () => [{ name: "A", rows: a.get().rows }, { name: "B", rows: b.get().rows }];
    b.link(() => ({ sheets: tabs(), self: 1 }));
    expect(b.evaluator().value(0, 0)).toBe(10);
    a.set(setCells(a.get(), [{ r: 0, c: 0, v: "7" }]));
    expect(b.evaluator().value(0, 0)).toBe(70);
    let undone = false;
    a.set(insertRows(a.get(), 0), { undo: () => { undone = true; }, redo: () => {} });
    a.undo();
    expect(undone).toBe(true);
  });
  it("does not offer functions inside a quoted tab name", () => {
    expect(suggestions("='My su")).toEqual([]);
    expect(canPoint("=Sales!A1+")).toBe(true);
  });
});
