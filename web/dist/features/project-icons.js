/* NOX Archive project icon sheet: 20 line glyphs on a 24px grid. Open shapes with one stroke weight stay readable at 16px. */
const sheet = {
  folder: ["Folder", `<path d="M3.5 7a2 2 0 0 1 2-2h3.6l2.2 2.5h7.2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/>`],
  board: ["Board", `<rect x="3.5" y="4" width="4.4" height="16" rx="1.4"/><rect x="9.8" y="4" width="4.4" height="10" rx="1.4"/><rect x="16.1" y="4" width="4.4" height="13" rx="1.4"/>`],
  document: ["Document", `<path d="M7 3.5h7l5 5V19a1.5 1.5 0 0 1-1.500 1.500h-10.500A1.500 1.500 0 0 1 5.500 19V5A1.500 1.500 0 0 1 7 3.500ZM13.500 4v5h5M9 13.500h6M9 17h4"/>`],
  chat: ["Chat", `<path d="M5.500 4.500h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H12l-4.500 3.500v-3.500h-2a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM8 9h8M8 12.500h5"/>`],
  calendar: ["Calendar", `<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M8.500 14h.1M12 14h.1M15.500 14h.1"/>`],
  checklist: ["Checklist", `<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.300 2.800 2.800 5.400-5.800"/>`],
  target: ["Target", `<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12h.1"/>`],
  chart: ["Chart", `<path d="M4 4v16h16M8.500 16v-4M12.500 16V8M16.500 16v-6"/>`],
  bolt: ["Sprint", `<path d="M13 3 5.500 13.500h5.500L10 21l8.500-11h-6Z"/>`],
  flag: ["Roadmap", `<path d="M6 21V4M6 5h11.500l-3 4 3 4H6"/>`],
  rocket: ["Launch", `<path d="M12 3c3.200 2.200 4.700 5.400 4.700 9l-1.200 4.500h-7L7.300 12c0-3.600 1.500-6.800 4.700-9ZM7.600 13 4.500 15.500V19l4-2M16.400 13l3.100 2.500V19l-4-2M10.500 19.500v1.5M13.500 19.500v1.5"/><circle cx="12" cy="10" r="1.7"/>`],
  idea: ["Idea", `<path d="M9.500 16.500c0-1.800-3.300-3.200-3.300-7a5.800 5.800 0 0 1 11.600 0c0 3.800-3.300 5.200-3.300 7ZM9.800 19.200h4.400M11 21.500h2"/>`],
  lab: ["Experiments", `<path d="M9.500 3.500h5M10.500 3.500V9L5.300 18a1.700 1.700 0 0 0 1.500 2.500h10.400a1.700 1.700 0 0 0 1.500-2.500L13.500 9V3.500M8 14.500h8"/>`],
  code: ["Build", `<path d="m8 7-4.500 5L8 17M16 7l4.500 5-4.500 5M13.500 5.500l-3 13"/>`],
  book: ["Library", `<path d="M5.500 6a2.500 2.500 0 0 1 2.500-2.500h10.500v14H8A2.500 2.500 0 0 0 5.500 20ZM5.500 20a2.500 2.500 0 0 0 2.500 1h10.500v-3.500M9 8h6"/>`],
  vault: ["Vault", `<rect x="4.5" y="10" width="15" height="10.5" rx="2.5"/><path d="M8 10V7.500a4 4 0 0 1 8 0V10M12 14v2.500"/>`],
  team: ["Team", `<circle cx="9" cy="8.5" r="3"/><path d="M3.500 19.500a5.500 5.500 0 0 1 11 0M15.500 5.800a3 3 0 0 1 0 5.400M17.500 14.500a5.500 5.500 0 0 1 3 5"/>`],
  pen: ["Design", `<path d="M4.500 19.500l1-4L16 5a2.100 2.100 0 0 1 3 3L8.500 18.500ZM14 7l3 3"/>`],
  star: ["Favourite", `<path d="m12 3.500 2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.800l-5.200 2.700 1-5.800-4.200-4.100 5.800-.8Z"/>`],
  layers: ["Layers", `<path d="M12 3.500 21 8.500l-9 5-9-5ZM3.500 12.500 12 17.200l8.500-4.700M3.500 16.300 12 21l8.500-4.700"/>`],
};
export const PROJECT_ICON_IDS = Object.keys(sheet);
/** Older emoji symbols map onto the custom sheet so existing projects keep a matching glyph. */
const LEGACY_EMOJI = { "🚀": "rocket", "📁": "folder", "💡": "idea", "🎯": "target", "🎨": "pen", "🧪": "lab", "📊": "chart", "🛠️": "code", "🌱": "layers", "⚡": "bolt", "📚": "book", "🏠": "folder", "✈️": "flag", "💼": "board", "🔥": "bolt", "🌍": "layers", "🎧": "chat", "🛒": "checklist", "❤️": "star", "⭐": "star" };

/** Resolves a stored icon (id or older emoji) to a sheet id, or null when it is not part of the sheet. @param {unknown} value Stored icon. @returns {string|null} Icon id. */
export function resolveProjectIcon(value) { return typeof value === "string" ? (sheet[value] ? value : LEGACY_EMOJI[value] || null) : null; }
/** Returns the accessible name of an icon id. @param {string} id Icon id. @returns {string} Label. */
export function projectIconLabel(id) { return sheet[id]?.[0] || "Icon"; }
/** Returns decorative inline SVG for an icon id. @param {string} id Icon id. @returns {string} SVG markup. */
export function projectIconSvg(id) { return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${(sheet[id] || sheet.folder)[1]}</svg>`; }
