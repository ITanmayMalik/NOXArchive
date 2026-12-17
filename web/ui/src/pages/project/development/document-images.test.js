import { describe, expect, it } from "vitest";
import { documentImages } from "./document-images.js";

const png = "data:image/png;base64,AAAA";
const note = (id, project, html) => ({ id, project, body: "Plan\nmore", html });

describe("documentImages", () => {
  it("lists each picture in this project's documents once", () => {
    const notes = [note("a", "p1", `<p><img src="${png}" alt=""></p><img src="${png}">`), note("b", "p2", `<img src="data:image/webp;base64,BBBB">`)];
    expect(documentImages(notes, "p1")).toEqual([{ src: png, type: "png", noteId: "a", title: "Plan" }]);
  });
  it("ignores pictures that are not stored in the document", () => {
    expect(documentImages([note("a", "p1", `<img src="https://example.com/x.png">`)], "p1")).toEqual([]);
  });
});
