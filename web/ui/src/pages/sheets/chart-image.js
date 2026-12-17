const STYLES = ["fill", "stroke", "stroke-width", "stroke-linejoin", "opacity", "font-family", "font-size", "font-weight"];
const NS = "http://www.w3.org/2000/svg";

/** Draws a chart card (title, plot and series names) as a picture in the light colours, ready for a page. */
export async function chartImage(card) {
  const root = document.documentElement, theme = root.dataset.theme;
  const svg = card.querySelector(":scope > svg");
  if (!svg) throw new Error("This chart has nothing to draw yet.");
  root.dataset.theme = "light"; // read and put back before anything is painted
  let copy, ink, keys;
  try {
    copy = svg.cloneNode(true);
    const from = svg.querySelectorAll("*"), to = copy.querySelectorAll("*");
    from.forEach((node, i) => { const style = getComputedStyle(node); for (const name of STYLES) to[i].style.setProperty(name, style.getPropertyValue(name)); });
    ink = getComputedStyle(svg).fontFamily;
    keys = [...card.querySelectorAll("figcaption span")].map((span) => ({ name: span.textContent, color: getComputedStyle(span.querySelector("i")).backgroundColor }));
  } finally {
    if (theme === undefined) delete root.dataset.theme; else root.dataset.theme = theme;
  }
  const [, , width, height] = svg.getAttribute("viewBox").split(" ").map(Number);
  const title = card.querySelector(".sx-chart-title")?.value.trim() || "";
  const top = title ? 28 : 0, bottom = keys.length ? 24 : 0;
  const page = document.createElementNS(NS, "svg");
  for (const [name, value] of Object.entries({ xmlns: NS, width: width * 2, height: (height + top + bottom) * 2, viewBox: `0 0 ${width} ${height + top + bottom}` })) page.setAttribute(name, value);
  const add = (tag, attributes, text) => { const node = document.createElementNS(NS, tag); for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value); if (text) node.textContent = text; page.append(node); };
  add("rect", { width: "100%", height: "100%", fill: "#fff" });
  if (title) add("text", { x: 8, y: 19, fill: "#1b1f1c", "font-family": ink, "font-size": 14, "font-weight": 600 }, title);
  copy.setAttribute("y", top); copy.setAttribute("width", width); copy.setAttribute("height", height);
  page.append(copy);
  keys.forEach((key, i) => { const x = 8 + i * (width / keys.length); add("rect", { x, y: height + top + 7, width: 10, height: 10, rx: 2, fill: key.color }); add("text", { x: x + 16, y: height + top + 16, fill: "#1b1f1c", "font-family": ink, "font-size": 11 }, key.name.slice(0, 18)); });
  const picture = new Image();
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(page))}`;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = picture.width; canvas.height = picture.height;
  canvas.getContext("2d").drawImage(picture, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return new File([blob], `${(title || "chart").replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0, 50)}.png`, { type: "image/png" });
}
