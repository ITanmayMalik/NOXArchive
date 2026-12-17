import { describe, expect, it } from "vitest";
import { spaced } from "../../../dist/features/voice-typing.js";

describe("dictated spacing", () => {
  it("adds one space after existing words only", () => {
    expect(spaced("", "Hello")).toBe("Hello");
    expect(spaced("Hello", "there")).toBe(" there");
    expect(spaced("Hello ", "there")).toBe("there");
    expect(spaced("Hello", ", there")).toBe(", there");
    expect(spaced("Hello", "")).toBe("");
  });
});
