import { describe, it, expect } from "vitest";
import { writeXlsx, readXlsx, unzip } from "./xlsx.js";
import { emptyData, setCells, setFormat } from "./model.js";
import { fromWorkbook } from "./workbook.js";

const fill = (rows) => setCells(emptyData(), rows.flatMap((row, r) => row.map((v, c) => ({ r, c, v }))));

describe("Excel files", () => {
  it("round-trips values, formulas, tabs, styles and layout", async () => {
    let first = fill([["Item", "Price", "When"], ["Tea & <milk>", "3.5", "2026-03-05"], ["Total", "=SUM(B2:B2)", "TRUE"]]);
    first = setFormat(first, { r1: 1, c1: 1, r2: 1, c2: 1 }, { n: "cur", b: true, d: 3 });
    first = setFormat(first, { r1: 1, c1: 2, r2: 1, c2: 2 }, { n: "date" });
    first = { ...first, merges: [{ r1: 3, c1: 0, r2: 3, c2: 1 }], widths: { 0: 180 }, frozenRows: 1, frozen: true, hidCols: [4], hidRows: [5], names: [{ name: "Prices", r1: 1, c1: 1, r2: 1, c2: 1 }] };
    const bytes = writeXlsx([{ name: "Sales", data: first }, { name: "My tab", data: fill([["=Sales!B3*2"], ["=SEQUENCE(2)"]]) }]);
    expect(Object.keys(await unzip(bytes))).toContain("xl/worksheets/sheet2.xml");
    const note = await readXlsx(bytes), [a, b] = fromWorkbook(note);
    expect([a.name, b.name]).toEqual(["Sales", "My tab"]);
    expect(a.data.rows.slice(0, 3)).toEqual([["Item", "Price", "When"], ["Tea & <milk>", "3.5", "2026-03-05"], ["Total", "=SUM(B2:B2)", "TRUE"]]);
    expect(a.data.fmt["1,1"]).toMatchObject({ n: "cur", b: 1, d: 3 });
    expect(a.data.fmt["1,2"]).toMatchObject({ n: "date" });
    expect(a.data).toMatchObject({ merges: first.merges, frozenRows: 1, hidCols: [4], hidRows: [5], names: first.names });
    expect(Math.abs(a.data.widths[0] - 180)).toBeLessThan(2);
    expect(b.data.rows[0][0]).toBe("=Sales!B3*2");
  });
  it("says so when a file is not a workbook", async () => {
    await expect(readXlsx(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3]))).rejects.toThrow("not a readable Excel");
  });
});
