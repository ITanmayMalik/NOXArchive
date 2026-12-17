import { MIN_COL_WIDTH, MAX_COL_WIDTH, keyOf } from "./model.js";

/** The width a column needs for its longest cell. `measure(text, format)` returns the text's width in pixels. */
export function fitWidth(data, col, textOf, measure) {
  let widest = 0;
  for (let r = 0; r < data.rows.length; r++) {
    if (data.merges?.some((m) => r >= m.r1 && r <= m.r2 && col >= m.c1 && col <= m.c2 && m.c1 !== m.c2)) continue; // spans several columns
    const f = data.fmt[keyOf(r, col)], text = textOf(r, col, f);
    if (text) widest = Math.max(widest, ...String(text).split("\n").map((line) => measure(line, f)));
  }
  if (!widest) return null;
  const filtered = data.filter && col >= data.filter.c1 && col <= data.filter.c2 ? 22 : 0; // room for the filter button
  return Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, Math.ceil(widest) + 14 + filtered));
}
