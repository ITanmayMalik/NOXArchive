import { describe, expect, it } from "vitest";
import { paginate, pageSetup, printCss, PITCH, TEXT_HEIGHT } from "./pagination.js";

const stack = (count, height) => Array.from({ length: count }, (_, i) => ({ top: i * height, height }));

describe("pages", () => {
  it("starts a new page when a block would cross the bottom", () => {
    const blocks = stack(30, 100), { pushes, pages } = paginate(blocks);
    expect(pages).toBe(4);
    let shift = 0;
    blocks.forEach((b, i) => {
      const push = pushes.find((p) => p.index === i);
      if (push) shift += push.margin;
      const y = b.top + shift;
      expect((y % PITCH) + b.height).toBeLessThanOrEqual(TEXT_HEIGHT);
    });
  });
  it("leaves a block that is taller than a page where it is", () => {
    expect(paginate([{ top: 0, height: 2000 }])).toEqual({ pushes: [], pages: 2 });
    expect(paginate([])).toEqual({ pushes: [], pages: 1 });
  });
  it("cleans the setup and keeps typed text inside the print rule", () => {
    expect(pageSetup({ numbers: "sideways", header: 4 })).toEqual({ header: "", footer: "", numbers: "none", skipFirst: false });
    const css = printCss({ header: 'a"}</style>', numbers: "bottom-center", skipFirst: true });
    expect(css).not.toContain("</style>");
    expect(css).toContain("counter(page)");
    expect(css).toContain("@page :first");
  });
});
