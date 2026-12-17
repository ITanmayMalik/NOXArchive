import { describe, it, expect } from "vitest";
import { fitWidth } from "./fit.js";
import { emptyData, MIN_COL_WIDTH, MAX_COL_WIDTH } from "./model.js";

const measure = (text) => text.length * 10;
const of = (d) => (r, c) => d.rows[r]?.[c] ?? "";

describe("fit a column to its text", () => {
  it("uses the longest cell, within the width limits", () => {
    const d = { ...emptyData(), rows: [["ab"], ["a much longer value"], ["x".repeat(500)]] };
    expect(fitWidth({ ...d, rows: d.rows.slice(0, 2) }, 0, of(d), measure)).toBe(204);
    expect(fitWidth(d, 0, of(d), measure)).toBe(MAX_COL_WIDTH);
    expect(fitWidth({ ...d, rows: [["a"]] }, 0, () => "a", measure)).toBe(Math.max(MIN_COL_WIDTH, 24));
  });
  it("leaves an empty column alone", () => expect(fitWidth(emptyData(), 0, () => "", measure)).toBeNull());
});
