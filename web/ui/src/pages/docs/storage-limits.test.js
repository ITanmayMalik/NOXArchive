import { describe, it, expect } from "vitest";
import { limitsFor, usageBytes, checkUpload, meterLabel, MB, GB } from "./storage-limits.js";

describe("limitsFor", () => {
  it("gives free 200 MB pooled total and guest 50 MB device total, 10 MB per file", () => {
    for (const id of ["free", "mystery", undefined]) expect(limitsFor(id)).toEqual({ totalBytes: 200 * MB, fileBytes: 10 * MB });
    expect(limitsFor("guest")).toEqual({ totalBytes: 50 * MB, fileBytes: 10 * MB });
  });
  it("gives premium 2 GB / 25 MB, business 10 GB / 50 MB, and solo 5 GB / 50 MB", () => {
    expect(limitsFor("premium")).toEqual({ totalBytes: 2 * GB, fileBytes: 25 * MB });
    expect(limitsFor("business")).toEqual({ totalBytes: 10 * GB, fileBytes: 50 * MB });
    expect(limitsFor("solo")).toEqual({ totalBytes: 5 * GB, fileBytes: 50 * MB });
  });
});

describe("usageBytes", () => {
  it("sums html/body, comments and sheet rows", () => {
    expect(usageBytes({ notes: [] })).toBe(0);
    expect(usageBytes({ notes: [{ body: "abcd" }, { html: "<p>abcdef</p>", body: "abcdef" }, { kind: "sheet", rows: [["a"]] }] })).toBe(4 + 13 + 7);
  });
});

describe("checkUpload", () => {
  it("accepts a file within limits", () => expect(checkUpload("free", 1 * MB, 2 * MB)).toEqual({ ok: true, reason: "" }));
  it("rejects a file over the per-file cap", () => {
    const r = checkUpload("free", 0, 11 * MB);
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/per file/);
  });
  it("rejects when pooled workspace storage would be exceeded", () => {
    const r = checkUpload("free", 195 * MB, 6 * MB);
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/storage limit/);
  });
  it("enforces the 5 GB pooled cap on Unlimited Solo", () => expect(checkUpload("solo", 5 * GB - MB, 2 * MB).ok).toBe(false));
  it("rejects empty files", () => expect(checkUpload("premium", 0, 0).ok).toBe(false));
});

describe("meterLabel", () => {
  it("formats usage against the plan total", () => {
    expect(meterLabel("free", 12.4 * MB)).toBe("12.4 of 200 MB");
    expect(meterLabel("premium", 1.5 * GB)).toBe("1.5 of 2 GB");
  });
});
