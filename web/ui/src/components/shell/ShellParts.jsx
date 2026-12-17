import { createElement } from "react";
import { NavLink } from "react-router-dom";
import { icon } from "../../../../dist/icons.js";
const attrMap = { class: "className", "stroke-width": "strokeWidth", "stroke-linecap": "strokeLinecap", "stroke-linejoin": "strokeLinejoin", "fill-rule": "fillRule", "clip-rule": "clipRule", viewbox: "viewBox", tabindex: "tabIndex" };
const cache = new Map();
/** Turns one of the app's own trusted SVG strings into React elements (no wrapper node, no innerHTML). */
function toReact(node, key = 0) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return null;
  const props = { key };
  for (const a of node.attributes) props[attrMap[a.name] || a.name] = a.value;
  return createElement(node.localName === "svg" ? "svg" : node.localName, props, ...[...node.childNodes].map((c, i) => toReact(c, i)));
}
/** Same icon artwork as the legacy `icon(name)` helper. */
export function Icon({ name }) {
  if (!cache.has(name)) cache.set(name, toReact(new DOMParser().parseFromString(icon(name), "image/svg+xml").documentElement));
  return cache.get(name);
}
export const destinations = [["home", "Home"], ["projects", "Projects"], ["docs", "Docs"], ["insights", "Insights"], ["chats", "Chats"]];
const link = (active) => ([name, label]) => (
  <a key={name} href={`/${name}`} aria-label={label} title={label} aria-current={name === active ? "page" : undefined}><Icon name={name === "docs" ? "note" : name} /><span>{label}</span></a>);
export const MainNav = ({ active }) => <nav id="main-nav">{destinations.map(link(active))}</nav>;
export const MobileNav = ({ active }) => <nav className="mobile-nav" id="mobile-nav" aria-label="Main navigation">{destinations.filter(([n]) => n !== "docs").map(link(active))}</nav>;

