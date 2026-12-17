import { DOC_FONT_IDS } from "./document-fonts.js";
const tags = new Set(["PRE", "P", "H1", "H2", "H3", "STRONG", "B", "EM", "I", "U", "S", "SPAN", "BR", "UL", "OL", "LI", "BLOCKQUOTE", "A"]);
const discard = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "IMG", "VIDEO", "AUDIO", "LINK", "META", "FORM", "INPUT", "BUTTON"]);
const classes = new RegExp(`^doc-(?:font-(?:${DOC_FONT_IDS.join("|")})|size-(?:[5-9]|[1-6][0-9]|7[0-5])|align-(?:left|center|right|justify)|indent-[1-4]|line-(?:100|115|150|200)|code|todo|done|callout|divider)$`);
// Text and highlight colours are the only styles kept. rgb(1, 2, 3) is the editor's "default colour" marker.
const colour = /^(?:#[0-9a-f]{3,6}|rgb\(\d{1,3}, \d{1,3}, \d{1,3}\))$/i;
export const documentColor = (value) => (colour.test(value || "") && value !== "rgb(1, 2, 3)" ? value : "");
export const DOCUMENT_HTML_LIMIT = 8_000_000;
export const DOCUMENT_TEXT_LIMIT = 8_000_000;

/**
 * Permits only safe user-authored web and email links.
 * @param {string} value User-entered address.
 * @returns {string|null} Normalized permitted URL.
 */
export function documentLink(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:", "mailto:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

/**
 * Converts plain-body legacy notes to safe paragraphs without interpreting markup.
 * @param {string} value Plain document body.
 * @returns {string} Safe paragraph HTML.
 */
export function plainDocumentHtml(value) {
  const escape = (text) => text.replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
  return String(value ?? "").replace(/\n{16,}/g, "\n\n").split("\n").map((line) => `<p>${escape(line) || "<br>"}</p>`).join("");
}

// An older "Clear formatting" doubled the blank lines on every press, until a document was too big to open. A run that
// long is never written by hand, so it is cut to one line, on the text itself, before anything has to parse it.
export const squeezeBlankLines = (html) => html.replace(/(?:<p(?: class="[^"]*")?>(?:<br ?\/?>)?<\/p>\s*){15,}/g, "<p><br></p>");

/**
 * Tests a presentation class against the document's finite style vocabulary.
 * @param {string} value Candidate class.
 * @returns {boolean} Whether the class is permitted.
 */
export function documentClass(value) { return classes.test(value); }

/**
 * Rebuilds rich HTML from a small allowlist; events, styles and embedded resources are discarded.
 * @param {string} value Untrusted stored or pasted HTML.
 * @param {Document} owner Browser document supplying an inert template parser.
 * @returns {string} Safe markup containing only supported text formatting.
 */
export function sanitizeDocumentHtml(value, owner = document) {
  const html = squeezeBlankLines(String(value ?? ""));
  if (html.length > DOCUMENT_HTML_LIMIT) throw new RangeError("This document has too much formatting to save safely. Simplify the formatting or download the full text.");
  const input = owner.createElement("template");
  input.innerHTML = html;
  const output = owner.createElement("div");
  /** Rebuilds one text or allowed formatting node. @param {Node} node Source node. @param {Node} target Safe parent. */
  function append(node, target) {
    if (node.nodeType === 3) { target.append(owner.createTextNode(node.textContent)); return; }
    // A picture is kept only when its bytes are in the document itself; nothing is ever loaded from elsewhere.
    if (node.nodeType === 1 && node.tagName === "IMG") {
      const src = node.getAttribute("src") || "";
      if (src.length <= 400_000 && /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(src)) {
        const image = owner.createElement("img"); image.setAttribute("src", src); image.setAttribute("alt", (node.getAttribute("alt") || "").slice(0, 200)); target.append(image);
      }
      return;
    }
    // A picture is kept only when its bytes are in the document itself; nothing is ever loaded from elsewhere.
    if (node.nodeType === 1 && node.tagName === "IMG") {
      const src = node.getAttribute("src") || "";
      if (src.length <= 400_000 && /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(src)) {
        const image = owner.createElement("img"); image.setAttribute("src", src); image.setAttribute("alt", (node.getAttribute("alt") || "").slice(0, 200)); target.append(image);
      }
      return;
    }
    if (node.nodeType !== 1 || discard.has(node.tagName)) return;
    const tag = node.tagName === "DIV" ? "P" : node.tagName;
    if (!tags.has(tag)) { for (const child of node.childNodes) append(child, target); return; }
    const safe = owner.createElement(tag.toLowerCase());
    for (const name of node.classList) if (documentClass(name)) safe.classList.add(name);
    for (const name of ["color", "backgroundColor"]) if (documentColor(node.style?.[name])) safe.style[name] = node.style[name];
    // A code block holds plain text only: line breaks are kept, all markup inside is dropped.
    if (tag === "PRE") {
      const copy = node.cloneNode(true);
      for (const bad of copy.querySelectorAll("script,style,iframe,object,embed,svg,math,form,button")) bad.remove();
      for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
      safe.className = "doc-code"; safe.textContent = copy.textContent; target.append(safe); return;
    }
    if (tag === "A") {
      const href = documentLink(node.getAttribute("href") || "");
      if (href) { safe.setAttribute("href", href); safe.setAttribute("rel", "noopener noreferrer"); }
    }
    if (safe.classList.contains("doc-divider")) safe.setAttribute("contenteditable", "false");
    for (const child of node.childNodes) append(child, safe);
    target.append(safe);
  }
  for (const node of input.content.childNodes) append(node, output);
  // Formatting wrapped round whole paragraphs moves inside each of them; left outside, it multiplies lines on reload.
  const blockTags = "p,h1,h2,h3,li,ul,ol,blockquote";
  for (const wrapper of [...output.querySelectorAll("strong,b,em,i,u,s,span,a")].reverse()) {
    if (!wrapper.querySelector(blockTags)) continue;
    for (const leaf of wrapper.querySelectorAll("p,h1,h2,h3,li")) {
      if (leaf.querySelector(blockTags)) continue;
      const copy = wrapper.cloneNode(false); copy.append(...leaf.childNodes); leaf.append(copy);
    }
    wrapper.replaceWith(...wrapper.childNodes);
  }
  return output.innerHTML || "<p><br></p>";
}
