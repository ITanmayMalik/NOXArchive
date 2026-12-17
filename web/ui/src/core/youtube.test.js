import { describe, expect, it } from "vitest";
import { youtubeId } from "./youtube.js";

describe("youtubeId", () => {
  it("reads the common link forms", () => {
    for (const link of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtube.com/watch?t=3&v=dQw4w9WgXcQ", "see https://youtu.be/dQw4w9WgXcQ now", "youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/live/dQw4w9WgXcQ?feature=share"])
      expect(youtubeId(link)).toBe("dQw4w9WgXcQ");
  });
  it("ignores other sites, short ids and look-alike hosts", () => {
    for (const link of ["https://example.com/watch?v=dQw4w9WgXcQ", "https://notyoutube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/short", "hello"]) expect(youtubeId(link)).toBe("");
  });
});
