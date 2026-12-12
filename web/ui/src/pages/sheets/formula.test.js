import { describe, it, expect } from "vitest";
import { createEvaluator, evaluateText, displayText, isError, parseRef, colName, MAX_FORMULA, ERR } from "./formula.js";

const val = (text, rows) => evaluateText(text, rows);
const code = (text, rows) => { const v = val(text, rows); return isError(v) ? v.code : v; };
const sheet = (rows) => createEvaluator(rows);

describe("arithmetic", () => {
  it("handles precedence and parentheses", () => {
    expect(val("=1+2*3")).toBe(7);
    expect(val("=(1+2)*3")).toBe(9);
    expect(val("=2^3^2")).toBe(64);
    expect(val("=-2^2")).toBe(4);
    expect(val("=10/4")).toBe(2.5);
    expect(val("=50%")).toBe(0.5);
  });
  it("returns #DIV/0! for division by zero", () => {
    expect(code("=1/0")).toBe("#DIV/0!");
    expect(code("=A2/A3", [["1"], ["0"]])).toBe("#DIV/0!");
  });
  it("returns #VALUE! for text in arithmetic", () => {
    expect(code('="abc"+1')).toBe("#VALUE!");
    expect(val('="5"+1')).toBe(6);
  });
  it("never produces NaN or Infinity", () => {
    expect(code("=10^1000")).toBe("#VALUE!");
  });
});

describe("references and ranges", () => {
  const rows = [["=SUM(B1:B3)", "1"], ["", "2"], ["", "3"]];
  it("reads cell references and sums ranges", () => {
    expect(sheet(rows).value(0, 0)).toBe(6);
    expect(val("=B1+B2", [["", "4", "5"]].slice(0, 0))).toBe(0);
  });
  it("accepts absolute markers and lowercase", () => {
    expect(sheet([["=$B$1+b1", "4"]]).value(0, 0)).toBe(8);
  });
  it("returns #REF! for out of bounds references", () => {
    expect(code("=A0")).toBe("#REF!");
    expect(code("=A5001")).toBe("#REF!");
    expect(code("=ZZZ1")).toBe("#REF!");
  });
  it("parses A1 names", () => {
    expect(parseRef("AA10")).toEqual({ r: 9, c: 26 });
    expect(parseRef("A0")).toBeNull();
    expect(colName(0)).toBe("A"); expect(colName(26)).toBe("AA");
  });
});

describe("functions", () => {
  const data = [["=X", "10"], ["", "20"], ["", "abc"], ["", "30"]];
  const at = (f) => { const rows = data.map((r) => r.slice()); rows[0][0] = f; return sheet(rows).value(0, 0); };
  it("SUM AVERAGE MIN MAX COUNT ignore text in ranges", () => {
    expect(at("=SUM(B1:B4)")).toBe(60);
    expect(at("=AVERAGE(B1:B4)")).toBe(20);
    expect(at("=MIN(B1:B4)")).toBe(10);
    expect(at("=MAX(B1:B4)")).toBe(30);
    expect(at("=COUNT(B1:B4)")).toBe(3);
  });
  it("AVERAGE of nothing is #DIV/0!", () => {
    expect(isError(at("=AVERAGE(C1:C4)"))).toBe(true);
    expect(at("=AVERAGE(C1:C4)")).toBe(ERR.DIV0);
  });
  it("IF evaluates lazily", () => {
    expect(val('=IF(1>2,"yes","no")')).toBe("no");
    expect(val("=IF(1,1/0,5)")).toBe(ERR.DIV0);
    expect(val("=IF(0,1/0,5)")).toBe(5);
    expect(val("=IF(0,1)")).toBe(false);
  });
  it("ROUND and ABS", () => {
    expect(val("=ROUND(2.567,2)")).toBe(2.57);
    expect(val("=ROUND(-2.5)")).toBe(-3);
    expect(val("=ROUND(1234,-2)")).toBe(1200);
    expect(val("=ABS(-4.5)")).toBe(4.5);
  });
  it("compares and concatenates", () => {
    expect(val('="a"="A"')).toBe(true);
    expect(val("=3<>3")).toBe(false);
    expect(val("=2>=2")).toBe(true);
    expect(val('="x"&1&"y"')).toBe("x1y");
  });
  it("is case insensitive for function names and wrong arity is #VALUE!", () => {
    expect(val("=sum(1,2,3)")).toBe(6);
    expect(code("=ABS()")).toBe("#VALUE!");
    expect(code("=ROUND(1,2,3)")).toBe("#VALUE!");
  });
});

describe("circular references", () => {
  it("flags direct and indirect cycles as #REF!", () => {
    expect(sheet([["=A1"]]).value(0, 0)).toBe(ERR.REF);
    const s = sheet([["=B1", "=C1", "=A1"]]);
    expect(s.value(0, 0)).toBe(ERR.REF); expect(s.value(0, 1)).toBe(ERR.REF); expect(s.value(0, 2)).toBe(ERR.REF);
  });
  it("cells that merely depend on a cycle also show #REF!", () => {
    const s = sheet([["=B1", "=A1", "=A1+1"]]);
    expect(s.value(0, 2)).toBe(ERR.REF);
  });
  it("does not overflow the stack on a 5000 row running total", () => {
    const rows = Array.from({ length: 5000 }, (_, i) => (i === 0 ? ["1", "=A1"] : ["1", `=B${i}+A${i + 1}`]));
    expect(sheet(rows).value(4999, 1)).toBe(5000);
  });
});

describe("safety", () => {
  it("treats property names and code as unknown names, never executing them", () => {
    for (const bad of ["=constructor", "=__proto__", "=toString", "=hasOwnProperty", "=constructor.constructor('return 1')()", "=SUM.constructor(1)", "=this", "=window", "=process.exit(1)", "=alert(1)", "=import('x')"]) {
      const v = val(bad); expect(isError(v), bad).toBe(true);
    }
    expect(code("=constructor")).toBe("#NAME?");
    expect(code("=FOO(1)")).toBe("#NAME?");
  });
  it("rejects formulas over the length cap", () => {
    expect(code("=" + "1+".repeat(300) + "1")).toBe("#VALUE!");
    expect(code("=" + "1".repeat(MAX_FORMULA))).not.toBe("#VALUE!");
    expect(isError(val("=" + "(".repeat(100000)))).toBe(true);
  });
  it("survives deep nesting and long unary chains", () => {
    expect(code("=" + "(".repeat(200) + "1" + ")".repeat(200))).toBe("#VALUE!");
    expect(code("=" + "-".repeat(400) + "1")).toBe("#VALUE!");
  });
  it("rejects malformed syntax", () => {
    for (const bad of ["=1+", "=(1", "=1)", '="abc', "=SUM(1,", "=1 2", "=,", "=A1:", "=#"]) expect(isError(val(bad)), bad).toBe(true);
  });
  it("does not treat plain text as a formula", () => {
    expect(val("hello")).toBe("hello");
    expect(val("'=1+1")).toBe("=1+1");
    expect(val("=")).toBe("=");
  });
});

describe("display", () => {
  it("formats numbers, errors and booleans", () => {
    expect(displayText(0.1 + 0.2)).toBe("0.3");
    expect(displayText(1234.5, "cur")).toBe("$1,234.50");
    expect(displayText(0.256, "pct")).toBe("25.6%");
    expect(displayText(ERR.NAME)).toBe("#NAME?");
    expect(displayText(true)).toBe("TRUE");
    expect(displayText(null)).toBe("");
  });
});
