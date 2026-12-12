import { describe, it, expect } from "vitest";
import { limitsFor, usageBytes, checkUpload, meterLabel, MB, GB } from "./storage-limits.js";

describe("limitsFor", () => {
  it("gives free and guest 50 MB total, 10 MB per file", () => {
    for (const id of ["free", "guest", "mystery", undefined]) expect(limitsFor(id)).toEqual({ totalBytes: 50 * MB, fileBytes: 10 * MB });
  });
  it("gives paid plans 5 GB and 50 MB", () => {
    for (const id of ["premium", "business"]) expect(limitsFor(id)).toEqual({ totalBytes: 5 * GB, fileBytes: 50 * MB });
  });
  it("leaves the unlimited plan uncapped with 100 MB files", () => {
    expect(limitsFor("solo")).toEqual({ totalBytes: null, fileBytes: 100 * MB });
    expect(limitsFor({ id: "solo" }).totalBytes).toBeNull();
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
  it("rejects when total storage would be exceeded", () => {
    const r = checkUpload("free", 45 * MB, 6 * MB);
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/storage limit/);
  });
  it("never caps total on the unlimited plan", () => expect(checkUpload("solo", 900 * GB, 99 * MB).ok).toBe(true));
  it("rejects empty files", () => expect(checkUpload("premium", 0, 0).ok).toBe(false));
});

describe("meterLabel", () => {
  it("formats usage against the plan total", () => {
    expect(meterLabel("free", 12.4 * MB)).toBe("12.4 of 50 MB");
    expect(meterLabel("premium", 1.5 * GB)).toBe("1.5 of 5 GB");
  });
});
