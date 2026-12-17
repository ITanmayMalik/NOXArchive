import { describe, it, expect } from "vitest";
import { createEvaluator } from "./formula.js";
import { MORE_DOCS } from "./functions-more.js";

const calc = (formula, rows = []) => createEvaluator([...rows.map((r) => [...r]), [formula]]).value(rows.length, 0);
const data = [["2", "4"], ["4", "8"], ["6", "12"], ["-100", "a"], ["60", "b"], ["60", "c"]];

describe("more spreadsheet functions", () => {
  it.each([
    ["=HARMEAN(2,2)", 2], ["=DEVSQ(A1:A3)", 8], ["=COUNTUNIQUE(A4:A6)", 2], ["=CORREL(A1:A3,B1:B3)", 1], ["=SLOPE(B1:B3,A1:A3)", 2], ["=FORECAST(5,B1:B3,A1:A3)", 10],
    ["=MROUND(10,3)", 9], ["=EVEN(3)", 4], ["=ODD(2)", 3], ["=PERMUT(5,2)", 20], ["=BASE(5,2)", "101"], ["=DECIMAL(\"101\",2)", 5], ["=ROMAN(2026)", "MMXXVI"], ["=ARABIC(\"XIV\")", 14],
    ["=TRUE()", true], ["=N(\"x\")", 0], ["=DOLLAR(1234.5)", "$1,234.50"], ["=TEXTBEFORE(\"a-b\",\"-\")", "a"], ["=TEXTAFTER(\"a-b\",\"-\")", "b"], ["=ADDRESS(2,28)", "$AB$2"],
    ["=HOUR(TIME(14,30))", 14], ["=ISOWEEKNUM(\"2026-01-01\")", 1], ["=NETWORKDAYS(\"2026-12-14\",\"2026-12-20\")", 5], ["=WORKDAY(\"2026-12-18\",1)", "2026-12-21"],
    ["=SLN(100,10,9)", 10], ["=ROUND(IRR(A4:A6),3)", 0.131], ["=ROUND(IPMT(0.1,1,2,100),2)", -10], ["=ROUND(RATE(1,-110,100),3)", 0.1],
  ])("%s", (formula, want) => expect(calc(formula, data)).toEqual(want));

  it("runs every listed function", () => {
    for (const [name] of MORE_DOCS) expect(String(calc(`=${name}(1,1,1)`)), name).not.toBe("#NAME?");
  });
});
