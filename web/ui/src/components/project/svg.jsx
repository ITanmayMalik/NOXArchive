import { createElement } from "react";
// Turns the trusted, static icon-sheet SVG strings from the legacy app into React elements (no raw HTML injection).
const TAGS = new Set(["svg", "path", "rect", "circle", "g", "line", "ellipse", "polygon", "polyline"]);
const camel = (name) => /^(aria|data)-/.test(name) ? name : name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const cache = new Map();
function convert(node, key) {
  if (node.nodeType !== 1 || !TAGS.has(node.localName)) return null;
  const props = { key };
  for (const attribute of node.attributes) if (!/^on/i.test(attribute.name) && attribute.name !== "style") props[camel(attribute.name)] = attribute.value;
  return createElement(node.localName, props, ...[...node.childNodes].map((child, i) => convert(child, i)));
}
/** Parses a trusted SVG string once and returns a cached React element tree. @param {string} markup SVG source. @returns {import("react").ReactElement|null} Element. */
export function svgElement(markup) {
  if (!cache.has(markup)) {
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    cache.set(markup, doc.documentElement && doc.documentElement.localName === "svg" ? convert(doc.documentElement, 0) : null);
  }
  return cache.get(markup);
}
