import test from "node:test";
import assert from "node:assert/strict";
import { documentLink, documentClass, plainDocumentHtml, sanitizeDocumentHtml, DOCUMENT_HTML_LIMIT, DOCUMENT_TEXT_LIMIT } from "../dist/features/documents-sanitize.js";

test("document links reject active content and embedded account credentials", () => {
  assert.equal(documentLink("javascript:alert(1)"), null);
  assert.equal(documentLink("data:text/html,test"), null);
  assert.equal(documentLink("https://user:password@example.com"), null);
  assert.equal(documentLink("https://example.com/document"), "https://example.com/document");
  assert.equal(documentLink("mailto:hello@example.com"), "mailto:hello@example.com");
});
test("legacy note bodies are escaped without interpreting document text as markup", () => {
  assert.equal(plainDocumentHtml("<script>alert(1)</script>\nA & B"), "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p><p>A &amp; B</p>");
  assert.equal(plainDocumentHtml(""), "<p><br></p>");
});
test("document formatting accepts only finite presentation classes", () => {
  for (const name of ["doc-size-12", "doc-font-serif", "doc-align-right"]) assert.equal(documentClass(name), true);
  for (const name of ["custom-script", "doc-size-90000", "doc-font-url", "doc-align-left onclick=alert(1)"]) assert.equal(documentClass(name), false);
});
test("oversized rich HTML is rejected explicitly instead of silently truncated", () => {
  assert.throws(() => sanitizeDocumentHtml("x".repeat(DOCUMENT_HTML_LIMIT + 1), null), /too much formatting/);
});
test("legacy plain bodies retain their complete tail beyond the edit limit", () => {
  const legacy = "a".repeat(DOCUMENT_TEXT_LIMIT) + "KEEP THIS TAIL";
  assert.ok(plainDocumentHtml(legacy).endsWith("KEEP THIS TAIL</p>"));
});
