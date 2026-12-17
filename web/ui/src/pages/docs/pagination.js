/** US Letter at 96 dots to the inch with one-inch margins, and the space shown between two pages. */
export const LETTER = Object.freeze({ width: 816, height: 1056, margin: 96, gap: 24 });
export const TEXT_HEIGHT = LETTER.height - 2 * LETTER.margin;
export const PITCH = LETTER.height + LETTER.gap;

/**
 * Where page breaks fall. `blocks` are { top, height } in document order, measured from the first line with no breaks
 * applied. A block that would cross the bottom of a page moves to the next one; a block taller than a whole page is left
 * where it is, since there is nowhere it would fit.
 * @returns {{pushes:{index:number,margin:number}[], pages:number}} The margin above each moved block, and the page count.
 */
export function paginate(blocks) {
  const pushes = [];
  let shift = 0, bottom = 0, end = 0;
  blocks.forEach(({ top, height }, index) => {
    const y = top + shift, page = Math.floor(y / PITCH), limit = page * PITCH + TEXT_HEIGHT;
    if (y >= limit || (y > page * PITCH && y + height > limit && height <= TEXT_HEIGHT)) {
      const push = (page + 1) * PITCH - y;
      pushes.push({ index, margin: Math.max(0, top - bottom) + push });
      shift += push;
    }
    bottom = top + height;
    end = Math.max(end, top + shift + height);
  });
  return { pushes, pages: Math.max(1, Math.ceil((end + LETTER.gap) / PITCH)) };
}

const NUMBERS = ["none", "top-right", "bottom-center", "bottom-right"];
/** A document's header, footer and page numbering as plain, bounded values. */
export function pageSetup(value) {
  const text = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").slice(0, 200) : "");
  return { header: text(value?.header), footer: text(value?.footer), numbers: NUMBERS.includes(value?.numbers) ? value.numbers : "none", skipFirst: value?.skipFirst === true };
}

const cssText = (s) => `"${s.replace(/["\\<>\n\r]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;
/** The printed page: Letter paper, one-inch margins, and the header, footer and numbers in those margins. */
export function printCss(value) {
  const { header, footer, numbers, skipFirst } = pageSetup(value);
  const boxes = new Map();
  if (header) boxes.set("top-left", cssText(header));
  if (footer) boxes.set("bottom-left", cssText(footer));
  if (numbers !== "none") boxes.set(numbers, "counter(page)");
  const style = "font: 10pt Arial, Helvetica, sans-serif; color: #444;";
  const rules = [...boxes].map(([box, content]) => `@${box} { content: ${content}; ${style} }`).join(" ");
  const first = skipFirst && boxes.size ? ` @page :first { ${[...boxes.keys()].map((box) => `@${box} { content: none; }`).join(" ")} }` : "";
  return `@page { size: letter; margin: 1in; ${rules} }${first}`;
}
