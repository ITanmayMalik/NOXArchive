import { describe, expect, it } from "vitest";
import { fitWithin, refusal } from "./image-compress.js";

describe("pictures", () => {
  it("shrinks large ones and leaves small ones", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual([1600, 1200]);
    expect(fitWithin(300, 200, 1600)).toEqual([300, 200]);
  });
  it("accepts images only", () => {
    expect(refusal({ type: "video/mp4", size: 10 })).toMatch(/Videos/);
    expect(refusal({ type: "image/svg+xml", size: 10 })).not.toBe("");
    expect(refusal({ type: "image/png", size: 10 })).toBe("");
  });
});
