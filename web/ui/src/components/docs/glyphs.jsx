// The toolbar icons both editors use: large, plain shapes on one 24px grid.
const lines = (rows) => rows.map(([y, x1, x2]) => `M${x1} ${y}H${x2}`).join("");
const PATHS = {
  undo: "M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3",
  redo: "m15 5 5 5-5 5M20 10H10a6 6 0 0 0 0 12h3",
  print: "M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7zM17.5 11.5h.01",
  "align-left": lines([[5, 3, 21], [10, 3, 15], [15, 3, 21], [20, 3, 15]]),
  "align-center": lines([[5, 3, 21], [10, 7, 17], [15, 3, 21], [20, 7, 17]]),
  "align-right": lines([[5, 3, 21], [10, 9, 21], [15, 3, 21], [20, 9, 21]]),
  "align-justify": lines([[5, 3, 21], [10, 3, 21], [15, 3, 21], [20, 3, 21]]),
  indent: "M3 4h18M12 9h9M12 15h9M3 20h18M3 8.5 7 12l-4 3.500",
  outdent: "M3 4h18M12 9h9M12 15h9M3 20h18M7 8.5 3 12l4 3.500",
  bullets: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
  numbers: "M10 6h11M10 12h11M10 18h11M3 4.500 4.500 4v5M3 15h3l-3 4h3",
  link: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.500 1.500M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.500-1.500",
  image: "M3 4h18v16H3zM8.500 11a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M21 16l-5-5-9 9",
  clear: "M6 4h13M13 4 9 17M4 20h7M14 14l7 7M21 14l-7 7",
  wrap: "M3 5h18M3 12h15a3.500 3.500 0 0 1 0 7h-5M16 16l-3 3 3 3M3 19h5",
  merge: "M3 4h18v16H3zM6 12h4M8 9.500l2.500 2.500L8 14.500M18 12h-4M16 9.500 13.500 12l2.500 2.500",
  conditional: "M3 4h18v16H3zM3 10h18M3 15h18M10 4v16",
  sum: "M18 5H6l7 7-7 7h12",
  filter: "M3 4h18l-7 8v7l-4-2v-5z",
  chart: "M3 3v18h18M8 17v-5M13 17V7M18 17v-8",
  search: "M10.500 18a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15M16 16l5 5",
  data: "M12 8c5 0 8-1.300 8-3s-3-3-8-3-8 1.300-8 3 3 3 8 3M4 5v14c0 1.700 3 3 8 3s8-1.300 8-3V5M4 12c0 1.700 3 3 8 3s8-1.300 8-3",
};

export default function Glyph({ name }) {
  return <svg className="ed-glyph" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
