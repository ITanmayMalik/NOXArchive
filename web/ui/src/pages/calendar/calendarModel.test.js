import { describe, it, expect } from "vitest";
import { nextRecurringDue, localTimezoneLabel } from "./calendarModel.js";

describe("recurring task scheduling", () => {
  it("advances valid ISO days by daily, weekly, and monthly intervals", () => {
    expect(nextRecurringDue("2026-01-31", "daily")).toBe("2026-02-01");
    expect(nextRecurringDue("2026-02-24", "weekly")).toBe("2026-03-03");
    expect(nextRecurringDue("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(nextRecurringDue("invalid", "daily")).toBe("");
    expect(nextRecurringDue("2026-01-10", "")).toBe("");
  });
  it("returns a non-empty local timezone label", () => {
    expect(localTimezoneLabel().length).toBeGreaterThan(0);
  });
});
