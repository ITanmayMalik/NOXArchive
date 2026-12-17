import { describe, it, expect } from "vitest";
import { emptyData, setCells, insertRows, deleteRows, insertCols, deleteCols, sortByColumn, setFormat, pasteText, rangeToTsv, exportCsvText, fromNote, toNote, clearRange } from "./model.js";
import { rewriteRefs } from "./formula.js";
import { parseDelimited, toCsv, safeCsvCell } from "./csv.js";
import { createSheetStore } from "./store.js";

const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));

describe("csv", () => {
  it("parses quotes, embedded commas and newlines", () => {
    expect(parseDelimited('a,"b,c","d ""q"""\r\n1,2,3\n').rows).toEqual([["a", "b,c", 'd "q"'], ["1", "2", "3"]]);
    expect(parseDelimited('"x\ny",z').rows).toEqual([["x\ny", "z"]]);
  });
  it("never throws on unbalanced quotes and bounds its output", () => {
    expect(() => parseDelimited('"abc,def')).not.toThrow();
    const big = parseDelimited("a\n".repeat(6000));
    expect(big.rows.length).toBe(2000); expect(big.overflowRows).toBe(4000);
    expect(parseDelimited("x".repeat(9000)).rows[0][0].length).toBe(5000);
    expect(parseDelimited(Array(300).fill("1").join(",")).rows[0].length).toBe(250);
  });
  it("escapes formula injection on export but keeps real numbers", () => {
    expect(safeCsvCell("=cmd|' /C calc'!A0")).toBe("'=cmd|' /C calc'!A0");
    expect(safeCsvCell("+1")).toBe("'+1"); expect(safeCsvCell("@SUM(1)")).toBe("'@SUM(1)"); expect(safeCsvCell("-x")).toBe("'-x");
    expect(safeCsvCell(-5)).toBe("-5"); expect(safeCsvCell("ok")).toBe("ok");
    expect(toCsv([["a,b", '"q"']])).toBe('"a,b","""q"""');
  });
  it("exports computed values", () => {
    expect(exportCsvText(fill([["1", "2", "=A1+B1"], ["=HYPERLINK", "-text"]]))).toBe("1,2,3\r\n#NAME?,'-text,");
  });
});

describe("model", () => {
  it("sets cells immutably and clamps text", () => {
    const a = emptyData(), b = setCells(a, [{ r: 2, c: 1, v: "x".repeat(6000) }]);
    expect(a.rows.length).toBe(0); expect(b.rows[2][1].length).toBe(5000);
  });
  it("inserts and deletes rows and columns, moving formats", () => {
    let d = setFormat(fill([["a", "b"], ["c", "d"]]), { r1: 1, c1: 1, r2: 1, c2: 1 }, { b: true });
    d = insertRows(d, 1); expect(d.rows[2]).toEqual(["c", "d"]); expect(d.fmt["2,1"].b).toBe(1);
    d = deleteRows(d, 1); expect(d.rows[1]).toEqual(["c", "d"]);
    d = insertCols(d, 1); expect(d.rows[0]).toEqual(["a", "", "b"]); expect(d.fmt["1,2"].b).toBe(1);
    d = deleteCols(d, 1); expect(d.rows[0]).toEqual(["a", "b"]);
  });
  it("sorts numbers before text, blanks last, keeps the frozen header, both directions", () => {
    const d = fill([["name"], ["10"], ["2"], ["b"], [""], ["a"]]);
    expect(sortByColumn({ ...d, frozen: true }, 0, "asc").rows.map((r) => r[0] ?? "")).toEqual(["name", "2", "10", "a", "b", "", ]);
    expect(sortByColumn({ ...d, frozen: true }, 0, "desc").rows.map((r) => r[0] ?? "").slice(0, 5)).toEqual(["name", "b", "a", "10", "2"]);
  });
  it("keeps formulas pointing at the same data when rows and columns move", () => {
    let d = fill([["1", "=A1*2"], ["5", "=A2*2"], ["=SUM(A1:A2)", ""]]);
    d = insertRows(d, 1); expect(d.rows[2][1]).toBe("=A3*2"); expect(d.rows[3][0]).toBe("=SUM(A1:A3)");
    d = deleteRows(d, 0); expect(d.rows[2][0]).toBe("=SUM(A1:A2)"); expect(d.rows[1][1]).toBe("=A2*2");
    d = deleteRows(d, 1); expect(d.rows[1][0]).toBe("=SUM(A1:A1)");
    d = insertCols(fill([["1", "=A1+1", "=SUM(A1:B1)"]]), 0); expect(d.rows[0].slice(2)).toEqual(["=B1+1", "=SUM(B1:C1)"]);
    d = deleteCols(fill([["1", "2", "=B1"]]), 1); expect(d.rows[0][1]).toBe("=A0");
    expect(rewriteRefs('="A1"&A1', () => [5, 5])).toBe('="A1"&F6');
  });
  it("sorting moves formulas with their row", () => {
    const d = sortByColumn(fill([["3", "=A1*2"], ["1", "=A2*2"], ["2", "=A3*2"]]), 0, "asc");
    expect(d.rows.map((r) => r[1])).toEqual(["=A1*2", "=A2*2", "=A3*2"]); expect(d.rows.map((r) => r[0])).toEqual(["1", "2", "3"]);
  });
  it("round-trips tsv and pastes at a position", () => {
    const d = fill([["a", "b"], ["c", "d"]]);
    expect(rangeToTsv(d, { r1: 0, c1: 0, r2: 1, c2: 1 })).toBe("a\tb\nc\td");
    const p = pasteText(emptyData(), 1, 1, "x\ty\r\n1\t2\r\n");
    expect(p.data.rows[1]).toEqual(["", "x", "y"]); expect(p.range).toEqual({ r1: 1, c1: 1, r2: 2, c2: 2 });
  });
  it("serialises and restores, rejecting hostile metadata", () => {
    const d = setFormat(fill([["1", "2"]]), { r1: 0, c1: 0, r2: 0, c2: 0 }, { n: "cur" });
    const back = fromNote(toNote(d)); expect(back.rows).toEqual([["1", "2"]]); expect(back.fmt["0,0"].n).toBe("cur");
    const bad = fromNote({ rows: [["a"]], sheet: { fmt: { "__proto__": { b: 1 }, "x,y": { b: 1 }, "0,0": { n: "evil", a: "z" } }, widths: { "0": 99999 } } });
    expect(Object.keys(bad.fmt)).toEqual([]); expect(bad.widths["0"]).toBe(600);
  });
  it("clears ranges", () => { expect(clearRange(fill([["a", "b"]]), { r1: 0, c1: 0, r2: 0, c2: 0 }).rows[0]).toEqual(["", "b"]); });
});

describe("store", () => {
  it("undoes and redoes", () => {
    const s = createSheetStore(emptyData()); s.set(setCells(s.get(), [{ r: 0, c: 0, v: "x" }])); s.set(setCells(s.get(), [{ r: 0, c: 0, v: "y" }]));
    s.undo(); expect(s.get().rows[0][0]).toBe("x"); s.redo(); expect(s.get().rows[0][0]).toBe("y"); expect(s.canRedo()).toBe(false);
  });
});
