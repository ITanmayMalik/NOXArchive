// A spreadsheet's tabs. The first tab is stored where a one-tab sheet always was (`rows` and `sheet`), so older sheets,
// the read-only preview and the Android app keep working; the others live in `sheet.tabs`.
import { fromNote, toNote, emptyData } from "./model.js";

export const MAX_TABS = 20, TAB_NAME_MAX = 40;

export function uniqueName(tabs, wanted, except) {
  const taken = new Set(tabs.filter((t) => t.id !== except).map((t) => t.name.toLowerCase()));
  const base = String(wanted ?? "").trim().slice(0, TAB_NAME_MAX);
  if (base && !taken.has(base.toLowerCase())) return base;
  for (let i = base ? 2 : 1; ; i++) { const name = base ? `${base.slice(0, TAB_NAME_MAX - 4)} ${i}` : `Sheet${i}`; if (!taken.has(name.toLowerCase())) return name; }
}

export const newTab = (tabs, data = emptyData(), name = "") => ({ id: crypto.randomUUID(), name: uniqueName(tabs, name), data });

export function fromWorkbook(note) {
  const meta = note?.sheet && typeof note.sheet === "object" ? note.sheet : {};
  const tabs = [{ id: "first", name: uniqueName([], meta.name || "Sheet1"), data: fromNote(note) }];
  for (const t of (Array.isArray(meta.tabs) ? meta.tabs : []).slice(0, MAX_TABS - 1)) {
    if (!t || typeof t !== "object") continue;
    const id = typeof t.id === "string" && t.id && !tabs.some((x) => x.id === t.id) ? t.id : crypto.randomUUID();
    tabs.push({ id, name: uniqueName(tabs, t.name), data: fromNote({ rows: t.rows, sheet: t.sheet }) });
  }
  return tabs;
}

export function toWorkbook(tabs) {
  const [first, ...rest] = tabs, out = toNote(first.data);
  out.sheet.name = first.name;
  if (rest.length) out.sheet.tabs = rest.map((t) => ({ id: t.id, name: t.name, ...toNote(t.data) }));
  return out;
}
