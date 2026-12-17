import { describe, it, expect } from "vitest";
import { createEvaluator } from "./formula.js";
import { FUNCTION_DOCS } from "./functions.js";

const calc = (formula, rows = []) => createEvaluator([...rows.map((r) => [...r]), [formula]]).value(rows.length, 0);
const data = [["2", "a"], ["4", "b"], ["4", "a"], ["10", "c"]];

describe("added spreadsheet functions", () => {
  it.each([
    ["=CEILING(7,5)", 10], ["=FLOOR(7,5)", 5], ["=TRUNC(-2.7)", -2], ["=LOG10(1000)", 3], ["=LOG(8,2)", 3], ["=GCD(12,18)", 6], ["=LCM(4,6)", 12],
    ["=FACT(5)", 120], ["=COMBIN(5,2)", 10], ["=QUOTIENT(7,2)", 3], ["=SUMSQ(3,4)", 25], ["=MODE(A1:A4)", 4], ["=VARP(A1:A4)", 9], ["=STDEVP(A1:A4)", 3],
    ["=PERCENTILE(A1:A4,0.5)", 4], ["=QUARTILE(A1:A4,4)", 10], ["=RANK(10,A1:A4)", 1], ["=AVERAGEIFS(A1:A4,B1:B4,\"a\")", 3], ["=MAXIFS(A1:A4,B1:B4,\"a\")", 4],
    ["=IFS(A1>5,1,A1>1,2)", 2], ["=SWITCH(B2,\"a\",1,\"b\",2,0)", 2], ["=CHOOSE(2,5,6,7)", 6], ["=XOR(TRUE,TRUE)", false], ["=ISERROR(1/0)", true], ["=ISODD(3)", true],
    ["=FIND(\"b\",\"abc\")", 2], ["=SEARCH(\"B\",\"abc\")", 2], ["=REPLACE(\"abcd\",2,2,\"X\")", "aXd"], ["=REPT(\"ab\",3)", "ababab"], ["=CHAR(65)", "A"], ["=CODE(\"A\")", 65],
    ["=WEEKDAY(DATE(2026,12,16))", 4], ["=DAYS(DATE(2026,3,1),DATE(2026,2,1))", 28], ["=EDATE(DATE(2026,1,31),1)", "2026-02-28"], ["=EOMONTH(DATE(2026,1,15),1)", "2026-02-28"],
    ["=DATEDIF(DATE(2000,5,10),DATE(2026,5,9),\"Y\")", 25], ["=ROWS(A1:B4)", 4], ["=COLUMNS(A1:B4)", 2], ["=ROUND(PMT(0.01,12,-1000),2)", 88.85], ["=ROUND(FV(0.01,12,-100),2)", 1268.25],
    ["=ROUND(NPV(0.1,100,100),2)", 173.55],
  ])("%s", (formula, want) => expect(calc(formula, data)).toEqual(want));

  it("never fails to run a listed function", () => {
    for (const [name] of FUNCTION_DOCS) expect(String(calc(`=${name}(1,1,1)`)), name).not.toBe("#NAME?");
  });
});
