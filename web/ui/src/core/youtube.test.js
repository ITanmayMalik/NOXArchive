import { describe, expect, it } from "vitest";
import { youtubeId } from "./youtube.js";

describe("youtubeId", () => {
  it("reads the common link forms", () => {
    for (const link of ["https://www.youtube.com/watch?v=abcDEF12_-9", "https://youtube.com/watch?t=3&v=abcDEF12_-9", "see https://youtu.be/abcDEF12_-9 now", "youtube.com/shorts/abcDEF12_-9", "https://m.youtube.com/live/abcDEF12_-9?feature=share"])
      expect(youtubeId(link)).toBe("abcDEF12_-9");
  });
  it("ignores other sites, short ids and look-alike hosts", () => {
    for (const link of ["https://example.com/watch?v=abcDEF12_-9", "https://notyoutube.com/watch?v=abcDEF12_-9", "https://youtu.be/short", "hello"]) expect(youtubeId(link)).toBe("");
  });
});
