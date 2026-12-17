import { describe, it, expect } from "vitest";
import { emptyData, setBorders, fromNote, borderShadow, sidesOf } from "./model.js";
import { writeXlsx, readXlsx } from "./xlsx.js";

const block = { r1: 1, c1: 1, r2: 2, c2: 2 };
const sides = (d) => Object.fromEntries(Object.entries(d.fmt).map(([k, f]) => [k, f.bs]));

describe("borders", () => {
  it("draws each line between cells once", () => {
    expect(sides(setBorders(emptyData(), block, "all"))).toEqual({ "1,1": "tl", "1,2": "trl", "2,1": "tbl", "2,2": "trbl" });
    expect(sides(setBorders(emptyData(), block, "outer"))).toEqual({ "1,1": "tl", "1,2": "tr", "2,1": "bl", "2,2": "rb" });
    expect(sides(setBorders(emptyData(), block, "inner"))).toEqual({ "1,2": "l", "2,1": "t", "2,2": "tl" });
    expect(sides(setBorders(emptyData(), block, "bottom"))).toEqual({ "2,1": "b", "2,2": "b" });
  });
  it("adds to what is there, keeps thickness and colour, and clears neighbouring edges", () => {
    let d = setBorders(emptyData(), block, "top");
    d = setBorders(d, block, "left", { thick: true, colour: "#e53935" });
    expect(d.fmt["1,1"]).toEqual({ bs: "tl", bw: 2, bc: "#e53935" });
    d = setBorders(d, { r1: 0, c1: 1, r2: 0, c2: 2 }, "none");
    expect(sidesOf(d.fmt["1,2"])).toBe("");
    expect(d.fmt["1,1"].bs).toBe("l");
    expect(setBorders(d, block, "none").fmt).toEqual({});
  });
  it("reads saved borders, including the older all-sides setting", () => {
    const d = fromNote({ rows: [["a"]], sheet: { fmt: { "0,0": { bd: 1 }, "0,1": { bs: "tb", bw: 2, bc: "#000000" }, "0,2": { bs: "zz" } } } });
    expect(sidesOf(d.fmt["0,0"])).toBe("trbl");
    expect(borderShadow(d.fmt["0,1"])).toBe("inset 0 2px 0 #000000, inset 0 -2px 0 #000000");
    expect(d.fmt["0,2"]).toBeUndefined();
  });
});

describe("borders in Excel files", () => {
  it("keeps sides, thickness and colour through export and import", async () => {
    let d = setBorders(emptyData(), { r1: 0, c1: 0, r2: 0, c2: 0 }, "bottom", { thick: true, colour: "#e53935" });
    d = setBorders(d, { r1: 1, c1: 1, r2: 1, c2: 1 }, "outer");
    const note = await readXlsx(writeXlsx([{ name: "A", data: d }]));
    expect(note.sheet.fmt["0,0"]).toMatchObject({ bs: "b", bw: 2, bc: "#e53935" });
    expect(note.sheet.fmt["1,1"]).toMatchObject({ bs: "trbl" });
  });
});
