import { describe, it, expect } from "vitest";
import { addVersion, retentionFor } from "../../../../dist/features/doc-versions.js";

const DAY = 86_400_000, now = Date.UTC(2026, 11, 16);
const run = (planId, count, source = (i) => ({ title: "T", body: `text ${i}` })) => {
  const notes = [{ id: "n" }];
  for (let i = 0; i < count; i++) addVersion(notes, "n", source(i), { planId, now: now + i * 1000, id: `v${i}` });
  return notes[0].versions || [];
};

describe("version history limits", () => {
  it("keeps none for guests", () => expect(run("guest", 5)).toEqual([]));
  it("keeps the last 3 on Free, however old", () => {
    expect(run("free", 6).map((v) => v.id)).toEqual(["v3", "v4", "v5"]);
    expect(retentionFor("free").days).toBe(Infinity);
  });
  it("keeps up to 10 versions on paid plans", () => {
    for (const plan of ["premium", "business", "solo"]) expect(run(plan, 14)).toHaveLength(10);
  });
  it("drops paid versions older than 7 weeks", () => {
    const notes = [{ id: "n", versions: [{ id: "old", at: now - 50 * DAY, title: "T", body: "a" }, { id: "kept", at: now - 48 * DAY, title: "T", body: "b" }] }];
    addVersion(notes, "n", { title: "T", body: "c" }, { planId: "premium", now, id: "new" });
    expect(notes[0].versions.map((v) => v.id)).toEqual(["kept", "new"]);
  });
  it("versions sheets, and skips blank or unchanged ones", () => {
    const sheet = (v, nRows = 1000) => ({ kind: "sheet", title: "S", rows: [[v]], sheet: { v: 1, nRows } });
    expect(run("free", 1, () => sheet(""))).toEqual([]);
    expect(run("free", 3, (i) => sheet("same", 1000 + i))).toHaveLength(1);
    expect(run("free", 2, (i) => sheet(`n${i}`)).at(-1).rows).toEqual([["n1"]]);
  });
});
