import { describe, it, expect } from "vitest";
import { setFormat, picked, inkOn, hsvToHex, hexToHsv } from "./model.js";

const range = { r1: 0, c1: 0, r2: 0, c2: 0 };

describe("cell colours", () => {
  it("keeps names and #rrggbb, and drops anything else", () => {
    const data = { rows: [], fmt: {} };
    expect(setFormat(data, range, { bg: "#12abef" }).fmt["0,0"]).toEqual({ bg: "#12abef" });
    expect(setFormat(data, range, { fg: "red" }).fmt["0,0"]).toEqual({ fg: "red" });
    expect(setFormat(data, range, { bg: "url(x)" }).fmt["0,0"]).toBeUndefined();
  });
  it("draws picked colours inline, with readable text on a fill", () => {
    expect(picked({ bg: "red" })).toEqual({ fill: undefined, ink: undefined });
    expect(picked({ bg: "#101010" })).toEqual({ fill: "#101010", ink: "#ffffff" });
    expect(picked({ bg: "#101010", fg: "blue" }).ink).toBeUndefined();
    expect(inkOn("#fafafa")).toBe("#111111");
  });
});

describe("colour wheel maths", () => {
  it("turns hue, saturation and brightness into hex and back", () => {
    expect([hsvToHex(0, 1, 1), hsvToHex(120, 1, 1), hsvToHex(240, 1, 1), hsvToHex(0, 0, 1), hsvToHex(0, 0, 0)]).toEqual(["#ff0000", "#00ff00", "#0000ff", "#ffffff", "#000000"]);
    for (const hex of ["#7c2d12", "#1e88e5", "#abcdef"]) expect(hsvToHex(...hexToHsv(hex))).toBe(hex);
  });
});
