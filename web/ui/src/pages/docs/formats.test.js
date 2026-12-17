// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { sanitizeDocumentHtml } from "../../../../dist/features/documents-sanitize.js";
import { DOC_FONTS } from "../../../../dist/features/document-fonts.js";

describe("new document formatting survives a save", () => {
  it("keeps every offered font and sizes 5 to 75", () => {
    for (const font of DOC_FONTS) expect(sanitizeDocumentHtml(`<p><span class="doc-font-${font.id}">a</span></p>`)).toContain(`doc-font-${font.id}`);
    for (const size of [5, 11, 75]) expect(sanitizeDocumentHtml(`<p><span class="doc-size-${size}">a</span></p>`)).toContain(`doc-size-${size}`);
    for (const size of [4, 76]) expect(sanitizeDocumentHtml(`<p><span class="doc-size-${size}">a</span></p>`)).not.toContain("doc-size");
  });
  it("keeps code blocks as plain text", () => {
    const out = sanitizeDocumentHtml('<pre class="doc-code">a &lt; b<br>  <b>two</b><script>x()</script><img src=x onerror=y></pre>');
    expect(out).toBe('<pre class="doc-code">a &lt; b\n  two</pre>');
  });
});
