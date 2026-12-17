import { describe, it, expect } from "vitest";
import { evaluateText, shiftRefs } from "./formula.js";
import { FUNCTION_DOCS, buildFunctions } from "./functions.js";
import { accept, canPoint, formulaContext, suggestions } from "./autocomplete.js";
import { chartData, cleanCharts, parseRange, ticks } from "./charts.js";
import { emptyData, setCells, insertRows, deleteRows, fillRange, replaceAll, autoSum, toNote, fromNote, setFormat } from "./model.js";
import { createSheetStore } from "./store.js";

const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));
const table = [["Apple", "3"], ["Pear", "5"], ["Apple", "7"]];
const at = (formula) => { const v = evaluateText(formula, table); return v?.code ?? v; }; // the table starts at A2

describe("functions", () => {
  it("has an implementation for every suggestion", () => {
    const built = buildFunctions({ ERR: {} });
    expect(FUNCTION_DOCS.filter(([name]) => !built.has(name))).toEqual([]);
    expect(built.size).toBe(FUNCTION_DOCS.length);
  });
  it("counts, adds and looks up", () => {
    expect(at('=COUNTIF(A2:A4,"Apple")')).toBe(2);
    expect(at('=SUMIF(A2:A4,"Apple",B2:B4)')).toBe(10);
    expect(at('=SUMIFS(B2:B4,A2:A4,"Apple",B2:B4,">3")')).toBe(7);
    expect(at('=VLOOKUP("Pear",A2:B4,2,FALSE)')).toBe(5);
    expect(at('=XLOOKUP("Kiwi",A2:A4,B2:B4,"none")')).toBe("none");
    expect(at('=INDEX(B2:B4,MATCH("Pear",A2:A4,0))')).toBe(5);
    expect(at('=MATCH("Kiwi",A2:A4,0)')).toBe("#N/A");
    expect(at("=MEDIAN(B2:B4)")).toBe(5);
    expect(at('=IFERROR(1/0,"safe")')).toBe("safe");
    expect(at("=AND(1,0)")).toBe(false);
  });
  it("handles text, rounding and dates", () => {
    expect(at('=UPPER(LEFT("nox",2))&LEN("abc")')).toBe("NO3");
    expect(at('=TEXTJOIN("-",TRUE,A2:A4)')).toBe("Apple-Pear-Apple");
    expect(at("=ROUNDUP(1.21,1)")).toBe(1.3);
    expect(at("=ROUND(2.5)")).toBe(3);
    expect(at("=YEAR(DATE(2026,12,16))")).toBe(2026);
  });
});

describe("formula typing", () => {
  it("suggests while a name is being typed and hints inside a call", () => {
    expect(suggestions("=")[0][0]).toBe("SUM");
    expect(suggestions("=SUMI").map((d) => d[0])).toEqual(["SUMIF", "SUMIFS"]);
    expect(suggestions("=A1")).toEqual([]);
    expect(suggestions("hello")).toEqual([]);
    expect(formulaContext('=IF(A1>2,"x,y",').call).toEqual({ name: "IF", arg: 2 });
    expect(accept("=su", 3, "SUM")).toEqual({ text: "=SUM(", caret: 5 });
  });
  it("knows when a cell click should write its address", () => {
    expect(canPoint("=SUM(")).toBe(true);
    expect(canPoint("=A1+")).toBe(true);
    expect(canPoint("=A1")).toBe(false);
    expect(canPoint('="(')).toBe(false);
    expect(canPoint("plain (")).toBe(false);
  });
});

describe("filling and editing", () => {
  it("continues number series and moves relative references only", () => {
    const series = fillRange(fill([["1"], ["3"]]), { r1: 0, c1: 0, r2: 1, c2: 0 }, { r1: 0, c1: 0, r2: 3, c2: 0 });
    expect(series.rows.map((r) => r[0])).toEqual(["1", "3", "5", "7"]);
    expect(shiftRefs("=A1+$B$1+C$2", 2, 1)).toBe("=B3+$B$1+D$2");
  });
  it("replaces text and starts a sum", () => {
    expect(replaceAll(fill([["a.b", "A.B"]]), "a.b", "x").rows[0]).toEqual(["x", "x"]);
    expect(autoSum(fill([["2"], ["3"]]), 2, 0)).toBe("=SUM(A1:A2)");
  });
});

describe("charts", () => {
  const chart = { id: "c", type: "column", title: "", x: 0, y: 0, range: { r1: 1, c1: 0, r2: 3, c2: 1 } };
  it("reads headers and labels from the range", () => {
    const store = createSheetStore(fill([["Fruit", "Sold"], ...table]));
    expect(chartData(store.evaluator(), parseRange("A1:B4"), "column")).toEqual({ labels: ["Apple", "Pear", "Apple"], series: [{ name: "Sold", values: [3, 5, 7] }], dropped: 0 });
    expect(ticks(0, 7)).toEqual([0, 2, 4, 6, 8]);
  });
  it("stays on its data when rows move and survives saving", () => {
    const data = { ...fill(table), charts: [chart] };
    expect(insertRows(data, 0, 2).charts[0].range).toMatchObject({ r1: 3, r2: 5 });
    expect(deleteRows(data, 1, 3).charts).toEqual([]);
    const styled = setFormat(data, { r1: 0, c1: 0, r2: 0, c2: 0 }, { u: true, bg: "blue" });
    const back = fromNote(toNote(styled));
    expect(back.charts).toEqual([chart]);
    expect(back.fmt["0,0"]).toEqual({ u: 1, bg: "blue" });
    expect(cleanCharts([{ type: "nope", range: chart.range }])).toEqual([]);
  });
});
