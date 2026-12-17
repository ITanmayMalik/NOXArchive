// Printing (and so saving as PDF). The grid only draws what is on screen, so the whole sheet is written out as a table.
import { computedGrid, isHex, picked, sidesOf, fontStack } from "./model.js";
import { displayText } from "./formula.js";
import { inRect, ruleStyler } from "./rules.js";

export function printSheet(data, ev, title, { landscape = false, gridlines = true } = {}) {
  document.getElementById("sx-print")?.remove();
  const host = document.createElement("div"), table = document.createElement("table"), grid = computedGrid(data, ev), style = ruleStyler(data, ev);
  host.id = "sx-print"; if (!gridlines) host.className = "no-lines";
  const head = document.createElement("h1"); head.textContent = title || "Sheet"; host.append(head);
  const hiddenRows = new Set(data.hidRows ?? []), hiddenCols = new Set(data.hidCols ?? []);
  grid.forEach((row, r) => {
    if (hiddenRows.has(r)) return;
    const tr = table.insertRow();
    row.forEach((value, c) => {
      if (hiddenCols.has(c)) return;
      const merge = data.merges?.find((g) => inRect(g, r, c));
      if (merge && (merge.r1 !== r || merge.c1 !== c)) return;
      const td = tr.insertCell(), f = data.fmt[`${r},${c}`] ?? {};
      if (merge) { td.rowSpan = merge.r2 - merge.r1 + 1; td.colSpan = merge.c2 - merge.c1 + 1; }
      td.textContent = value === "" ? "" : displayText(ev.value(r, c), f.n, f.d);
      const rule = style(r, c, ev.value(r, c));
      td.className = [f.b && "is-b", f.i && "is-i", f.u && "is-u", f.s && "is-s", rule?.cls ?? (f.bg && !isHex(f.bg) && `bg-${f.bg}`), f.fg && !isHex(f.fg) && `fg-${f.fg}`, typeof value === "number" && "is-num"].filter(Boolean).join(" ");
      const own = picked(f);
      if (rule?.style) td.style.background = rule.style; else if (!rule?.cls && own.fill) td.style.background = own.fill;
      if (own.ink) td.style.color = own.ink;
      if (f.ff) td.style.fontFamily = fontStack(f.ff);
      if (f.fs) td.style.fontSize = `${f.fs}pt`;
      for (const side of sidesOf(f)) td.style[{ t: "borderTop", r: "borderRight", b: "borderBottom", l: "borderLeft" }[side]] = `${f.bw === 2 ? "2.5pt" : "1pt"} solid ${f.bc ?? "#111"}`;
      if (f.a) td.style.textAlign = { l: "left", c: "center", r: "right" }[f.a];
    });
  });
  const page = document.createElement("style"); page.textContent = `@page { size: ${landscape ? "landscape" : "portrait"}; margin: 12mm; }`;
  host.append(table, page); document.body.append(host);
  addEventListener("afterprint", () => host.remove(), { once: true });
  window.print();
}
