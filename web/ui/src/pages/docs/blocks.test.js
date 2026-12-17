import { describe, expect, it } from "vitest";
import { matchBlocks, shortcutFor } from "./blocks.js";
import { sanitizeDocumentHtml } from "../../../../dist/features/documents-sanitize.js";

describe("blocks", () => {
  it("turns typed markers into blocks", () => {
    expect([shortcutFor("# "), shortcutFor("[] "), shortcutFor("---"), shortcutFor("```")]).toEqual(["h1", "todo", "divider", "code"]);
    expect([shortcutFor("#"), shortcutFor("hello "), shortcutFor("a - ")]).toEqual(["", "", ""]);
  });
  it("finds blocks by name or other words", () => {
    expect(matchBlocks("check").map((t) => t.id)).toEqual(["todo"]);
  });
  it("keeps the new blocks when a document is saved", () => {
    const html = '<ul class="doc-todo"><li class="doc-done">a</li></ul><blockquote class="doc-callout">b</blockquote><p class="doc-divider"><br></p>';
    const saved = sanitizeDocumentHtml(html);
    for (const name of ["doc-todo", "doc-done", "doc-callout", "doc-divider"]) expect(saved).toContain(name);
  });
});
