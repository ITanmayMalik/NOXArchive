/** Fonts offered in documents. The first three use system fonts; the rest are free, self-hosted fonts under /fonts. */
export const DOC_FONTS = Object.freeze([
  Object.freeze({ id: "sans", label: "Arial", stack: `Arial, Helvetica, sans-serif` }),
  Object.freeze({ id: "serif", label: "Georgia", stack: `Georgia, serif` }),
  Object.freeze({ id: "mono", label: "Monospace", stack: `monospace` }),
  Object.freeze({ id: "inter", label: "Inter", stack: `"Inter", sans-serif` }),
  Object.freeze({ id: "opensans", label: "Open Sans", stack: `"Open Sans", sans-serif` }),
  Object.freeze({ id: "roboto", label: "Roboto", stack: `"Roboto", sans-serif` }),
  Object.freeze({ id: "lato", label: "Lato", stack: `"Lato", sans-serif` }),
  Object.freeze({ id: "merriweather", label: "Merriweather", stack: `"Merriweather", serif` }),
  Object.freeze({ id: "lora", label: "Lora", stack: `"Lora", serif` }),
  Object.freeze({ id: "playfair", label: "Playfair Display", stack: `"Playfair Display", serif` }),
  Object.freeze({ id: "sourcecode", label: "Source Code Pro", stack: `"Source Code Pro", monospace` }),
  Object.freeze({ id: "caveat", label: "Caveat (handwriting)", stack: `"Caveat", cursive` }),
]);
export const DOC_FONT_IDS = Object.freeze(DOC_FONTS.map((font) => font.id));
