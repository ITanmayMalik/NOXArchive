import { Icon as IconGlyph } from "../shell/ShellParts.jsx";
import Select from "../Select.jsx";
import SizeStepper from "../SizeStepper.jsx";
import { DOC_FONTS } from "../../../../dist/features/document-fonts.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "./sheets.css";
import SheetGrid from "./SheetGrid.jsx";
import FormulaInput from "./FormulaInput.jsx";
import ChartCard from "./ChartCard.jsx";
import { CHART_TYPES, MAX_CHARTS } from "../../pages/sheets/charts.js";
import SheetIcon from "./SheetIcon.jsx";
import TabStrip from "./TabStrip.jsx";
import { useLive, LiveMenu, Peers } from "./Live.jsx";
import ColorPicker from "./ColorPicker.jsx";
import BordersMenu from "./BordersMenu.jsx";
import CellMenu from "./CellMenu.jsx";
import VersionsDialog, { historyPlan } from "../docs/VersionsDialog.jsx";
import { addVersion, isDue } from "../../../../dist/features/doc-versions.js";
import { applySteps } from "../../pages/sheets/collab/ops.js";
import SheetDialog, { addCheckboxes } from "./SheetDialogs.jsx";
import { printSheet } from "../../pages/sheets/print.js";
import { fromWorkbook, toWorkbook, newTab, uniqueName } from "../../pages/sheets/workbook.js";
import { hiddenRows } from "../../pages/sheets/filter.js";
import { Breadcrumbs, NoteDialog } from "../docs/NoteDialog.jsx";
import TitleInput from "../docs/TitleInput.jsx";
import Glyph from "../docs/glyphs.jsx";
import { createSheetStore } from "../../pages/sheets/store.js";
import { clearRange, pasteText, rangeToTsv, rangeOf, rawAt, setFormat, setBorders, insertRows, deleteRows, insertCols, deleteCols, deleteShownRows, sortByColumn, followShifts, followRename, exportCsvText, summarize, keyOf, setCells, usedBounds, autoSum, findCells, replaceAll, mergeRange, unmergeRange, removeDuplicates, splitColumn } from "../../pages/sheets/model.js";
import { cellName, colName, displayText, quoteSheet, NUMBER_FORMATS } from "../../pages/sheets/formula.js";
import { overlaps, MAX_FROZEN_ROWS, MAX_FROZEN_COLS } from "../../pages/sheets/rules.js";
import { getWorkspace, update } from "../../core/workspace.js";
import { useEditorView, NavToggle } from "../docs/focus.jsx";
import { accountPlan } from "../../../../dist/features/cloud/account-session.js";
import { checkUpload, documentBytes, usageBytes, formatBytes } from "../../pages/docs/storage-limits.js";

export const SHEET_TITLE_MAX = 120, AUTOSAVE_MS = 300;
const HOME = Object.freeze({ ar: 0, ac: 0, fr: 0, fc: 0 });
const SAVED = ["rows", "fmt", "widths", "frozen", "nCols", "charts", "filter", "rules", "merges", "names", "hidRows", "hidCols", "frozenRows", "frozenCols"];

const safeFile = (t) => String(t || "sheet").replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0, 50) || "sheet";
function download(title, extension, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type })), a = document.createElement("a");
  a.href = url; a.download = `${safeFile(title)}.${extension}`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const bytesOf = (text) => new TextEncoder().encode(text).byteLength;

const FONT_OPTIONS = [...DOC_FONTS].sort((a, b) => a.label.localeCompare(b.label)).map((f) => ({ value: f.id, label: f.label, style: { fontFamily: f.stack } }));
const Tool = ({ label, onClick, pressed, disabled, children }) => <button type="button" className="sx-tool" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>;

/** The formula bar: shows the active cell's contents and edits them. */
function FxBar({ inputRef, pointRef, store, cell, raw, initial, onMove, onDone }) {
  const target = useRef(null);
  useEffect(() => { const input = inputRef.current; if (input && document.activeElement !== input) input.value = raw; }, [inputRef, cell.r, cell.c, raw]);
  const commit = () => {
    const at = target.current, input = inputRef.current; if (!at) return;
    if (input.value !== rawAt(store.get(), at.r, at.c)) store.set(setCells(store.get(), [{ ...at, v: input.value }]));
  };
  return <FormulaInput inputRef={inputRef} pointRef={pointRef} initial={initial} className="sx-fx-text" aria-label="Cell contents" maxLength={5000}
    onFocus={() => { target.current = { r: cell.r, c: cell.c }; }}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); commit(); const at = target.current ?? cell, back = e.shiftKey ? -1 : 1; onMove(at, e.key === "Enter" ? back : 0, e.key === "Tab" ? back : 0); }
      else if (e.key === "Escape") { e.preventDefault(); const at = target.current ?? cell; inputRef.current.value = rawAt(store.get(), at.r, at.c); onMove(at, 0, 0); }
    }}
    onBlur={() => { commit(); target.current = null; onDone?.(); }} />;
}

/** Find and replace across the sheet. */
function FindBar({ store, sel, onGo, onClose }) {
  const skipped = () => hiddenRows(store.get(), store.evaluator());
  const [query, setQuery] = useState(""), [swap, setSwap] = useState(""), [note, setNote] = useState("");
  const next = () => {
    const hits = findCells(store.get(), query, skipped(), store.evaluator());
    if (!hits.length) { setNote("No matches"); return; }
    const after = hits.findIndex((h) => h.r > sel.ar || (h.r === sel.ar && h.c > sel.ac)), at = after < 0 ? 0 : after;
    setNote(`${at + 1} of ${hits.length}`); onGo(hits[at]);
  };
  const all = () => { const before = store.get(); store.set(replaceAll(before, query, swap, skipped(), store.evaluator())); const n = store.get().rows.reduce((t, row, r) => t + row.filter((v, c) => v !== (before.rows[r]?.[c] ?? "")).length, 0); setNote(n ? `Replaced in ${n} cell${n > 1 ? "s" : ""}` : "No matches"); };
  return <div className="sx-find" role="search" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
    <input autoFocus aria-label="Find" placeholder="Find" value={query} onChange={(e) => { setQuery(e.target.value); setNote(""); }} onKeyDown={(e) => { if (e.key === "Enter") next(); }} />
    <input aria-label="Replace with" placeholder="Replace with" value={swap} onChange={(e) => setSwap(e.target.value)} />
    <button type="button" onClick={next} disabled={!query}>Next</button><button type="button" onClick={all} disabled={!query}>Replace all</button>
    <span role="status">{note}</span><button type="button" aria-label="Close find" onClick={onClose}><IconGlyph name="close" /></button>
  </div>;
}

// The same File, Edit, View, Insert and Format menus the document editor has. One stays open at a time.
function SheetMenu({ label, items }) {
  return <details className="doc-menu" name="sheet-menu" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}><summary>{label}</summary><div className="doc-menu-panel">
    {items.map(([text, act, cls]) => <button key={text} type="button" className={cls} onClick={(e) => { e.currentTarget.closest("details").open = false; act(); }}>{text}</button>)}
  </div></details>;
}

export default function SheetEditor({ note, onBack }) {
  const [navOpen, toggleNav] = useEditorView();
  const opened = useMemo(() => fromWorkbook(note).map((t) => ({ id: t.id, name: t.name, store: createSheetStore(t.data) })), [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tabs, setTabs] = useState(opened), [activeId, setActiveId] = useState(opened[0].id), [deleted, setDeleted] = useState(null);
  const tab = tabs.find((t) => t.id === activeId) ?? tabs[0], store = tab.store;
  const data = useSyncExternalStore(store.subscribe, store.get);
  const [sels, setSels] = useState({});
  const sel = sels[tab.id] ?? HOME;
  const setSel = useCallback((next) => setSels((all) => ({ ...all, [tab.id]: typeof next === "function" ? next(all[tab.id] ?? HOME) : next })), [tab.id]);
  const tabsRef = useRef(tabs); tabsRef.current = tabs;
  // Each tab's formulas can read the others.
  const bind = (s) => s.link(() => ({ sheets: tabsRef.current.map((t) => ({ name: t.name, rows: t.store.get().rows, names: t.store.get().names })), self: tabsRef.current.findIndex((t) => t.store === s) }));
  tabs.forEach((t) => bind(t.store));
  const [title, setTitle] = useState(note.title ?? "");
  const [status, setStatus] = useState({ kind: "saved", text: "Saved" });
  const [finding, setFinding] = useState(false), [dialog, setDialog] = useState(null), [draft, setDraft] = useState(null);
  const fx = useRef(null), pointRef = useRef(null);
  const app = useRef(null), api = useRef(null), timer = useRef(0), dirty = useRef(false), titleRef = useRef(title);
  const lastSavedAt = useRef(note.updatedAt || 0), syncingRemote = useRef(false);

  // Pure CSS flex fills the viewport cleanly; just ensure the window starts at the top.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  // Editing together: what others change is shown here, and what is changed here is sent to them.
  const book = () => tabsRef.current.map((t) => ({ id: t.id, name: t.name, data: t.store.get() }));
  const applyShared = (next, remote) => {
    const list = next.map((t) => {
      const have = tabsRef.current.find((x) => x.id === t.id);
      if (!have) { const s = createSheetStore(t.data); bind(s); return { id: t.id, name: t.name, store: s }; }
      if (remote === null) have.store.reset(t.data);
      else {
        const mine = remote.filter((step) => step.tab === t.id);
        have.store.sync(t.data, (d) => applySteps([{ id: t.id, name: t.name, data: d }], mine)[0].data);
      }
      return have.name === t.name ? have : { ...have, name: t.name };
    });
    if (list.length !== tabsRef.current.length || list.some((t, i) => t !== tabsRef.current[i])) { tabsRef.current = list; setTabs(list); schedule(); }
  };
  const titled = (next) => { if (next === (titleRef.current.trim() || "Untitled sheet")) return; setTitle(next); titleRef.current = next; schedule(); };
  const live = useLive({ note, book, apply: applyShared, saved: () => schedule(), titled });
  // Version history: the sheet as it was before this burst of editing.
  const [history, setHistory] = useState(false), [noteDialog, setNoteDialog] = useState(null);
  const keepVersion = (w, n) => addVersion(w.notes, n.id, { ...n }, { by: w.profile?.displayName || "You", planId: historyPlan() });
  const keepCurrent = () => {
    saveRef.current();
    let kept = null;
    update((w) => { const n = w.notes.find((x) => x.id === note.id); if (n) kept = keepVersion(w, n); });
    return !!kept;
  };
  /** Puts an old version back. The sheet as it is now is kept first, and each tab can also be undone. */
  const restoreVersion = (version) => {
    keepCurrent();
    const list = fromWorkbook(version).map((t) => {
      const have = tabsRef.current.find((x) => x.id === t.id);
      if (!have) { const s = createSheetStore(t.data); bind(s); return { id: t.id, name: t.name, store: s }; }
      have.store.set(t.data);
      return have.name === t.name ? have : { ...have, name: t.name };
    });
    if (version.title !== titleRef.current) { setTitle(version.title); titleRef.current = version.title; live.rename(version.title); }
    changeTabs(list);
    return "";
  };
  const save = () => {
    clearTimeout(timer.current); if (!dirty.current) return;
    const payload = toWorkbook(tabsRef.current.map((t) => ({ id: t.id, name: t.name, data: t.store.get() }))), size = bytesOf(JSON.stringify(payload));
    const current = getWorkspace().notes.find((n) => n.id === note.id);
    if (!current) { setStatus({ kind: "error", text: "Not saved: this sheet no longer exists." }); return; }
    const verdict = checkUpload(accountPlan(), usageBytes(getWorkspace()) - documentBytes(current), size);
    if (!verdict.ok) { setStatus({ kind: "error", text: `Not saved: ${verdict.reason}` }); return; }
    try {
      const now = Date.now();
      lastSavedAt.current = now;
      update((w) => { const n = w.notes.find((x) => x.id === note.id); if (isDue(n)) keepVersion(w, n); n.kind = "sheet"; n.editedBy = w.profile?.displayName || "You"; n.title = titleRef.current.trim().slice(0, SHEET_TITLE_MAX); n.rows = payload.rows; n.sheet = payload.sheet; if (n.live) n.live = { ...n.live, mark: live.mark(payload, n.live.mark) }; n.body = ""; n.updatedAt = now; });
      dirty.current = false; setStatus({ kind: "saved", text: `Saved · ${formatBytes(size)}` });
    } catch (error) { setStatus({ kind: "error", text: `Not saved: ${error.message || "storage error"}` }); }
  };
  const saveRef = useRef(save); saveRef.current = save;
  const schedule = () => { dirty.current = true; setStatus({ kind: "saving", text: "Saving…" }); clearTimeout(timer.current); timer.current = setTimeout(() => saveRef.current(), AUTOSAVE_MS); };
  useEffect(() => {
    const unsubs = tabs.map(({ store: s }) => { let prev = s.get(); return s.subscribe(() => { const d = s.get(); if (!syncingRemote.current && SAVED.some((k) => d[k] !== prev[k])) { schedule(); live.changed(); } prev = d; }); });
    const flush = () => saveRef.current();
    window.addEventListener("pagehide", flush); window.addEventListener("beforeunload", flush);
    return () => { unsubs.forEach((u) => u()); window.removeEventListener("pagehide", flush); window.removeEventListener("beforeunload", flush); };
  }, [tabs]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (note.live || dirty.current) return;
    const at = note.updatedAt || 0;
    if (at === lastSavedAt.current) return;
    lastSavedAt.current = at;
    if ((note.title ?? "") !== titleRef.current) { setTitle(note.title ?? ""); titleRef.current = note.title ?? ""; }
    syncingRemote.current = true;
    try {
      const next = fromWorkbook(note);
      const list = next.map((t) => {
        const have = tabsRef.current.find((x) => x.id === t.id);
        if (!have) { const s = createSheetStore(t.data); bind(s); return { id: t.id, name: t.name, store: s }; }
        have.store.reset(t.data);
        return have.name === t.name ? have : { ...have, name: t.name };
      });
      if (list.length !== tabsRef.current.length || list.some((t, i) => t !== tabsRef.current[i])) {
        tabsRef.current = list;
        setTabs(list);
        if (!list.some((t) => t.id === activeId)) setActiveId(list[0].id);
      }
    } finally {
      syncingRemote.current = false;
    }
  }, [note.id, note.updatedAt, note.title, note.live]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => saveRef.current(), []);

  // ----- tabs -----
  const changeTabs = (next) => { tabsRef.current = next; setTabs(next); schedule(); live.changed(); };
  const open = (id, focus = true) => { setActiveId(id); setFinding(false); if (focus) requestAnimationFrame(() => api.current?.focus()); };
  /** Choosing a tab. While a formula is waiting for a cell, it stays in the formula bar so a cell there can be clicked. */
  const pick = (id, focus = true) => {
    if (!draft && !pointRef.current?.canPoint()) return open(id, focus);
    setDraft((d) => d ?? { tabId: tab.id, r: sel.ar, c: sel.ac, text: document.activeElement.value });
    setActiveId(id); setFinding(false);
  };
  const home = draft && tabs.find((t) => t.id === draft.tabId);
  const endDraft = () => { if (!draft) return; setActiveId(draft.tabId); setSels((all) => ({ ...all, [draft.tabId]: { ar: draft.r, ac: draft.c, fr: draft.r, fc: draft.c } })); setDraft(null); };
  const addTab = (data, name, after = tabs.length - 1) => {
    const t = newTab(tabs, data, name), next = tabs.slice(), s = createSheetStore(t.data); bind(s); next.splice(after + 1, 0, { id: t.id, name: t.name, store: s });
    changeTabs(next); open(t.id);
  };
  const duplicate = (id) => { const at = tabs.findIndex((t) => t.id === id); const name = uniqueName(tabs, `${tabs[at].name} copy`); addTab(followRename(tabs[at].store.get(), tabs[at].name, name), name, at); };
  const rename = (id, wanted) => {
    const from = tabs.find((t) => t.id === id).name, to = uniqueName(tabs, wanted, id);
    if (from === to) return;
    changeTabs(tabs.map((t) => (t.id === id ? { ...t, name: to } : t)));
    tabs.forEach((t) => t.store.rewrite((d) => followRename(d, from, to)));
  };
  /** Inserts or deletes rows or columns here, and moves the references other tabs hold into this one with them. */
  const reshape = (op, shifts) => {
    const before = store.get(), name = tab.name; let next = op(before);
    if (next === before) return;
    next = followShifts(next, name, shifts);
    const others = tabs.filter((t) => t.store !== store).map((t) => t.store), undone = new Map();
    const apply = () => others.forEach((s, i) => {
      const was = s.get().rows; s.rewrite((d) => followShifts(d, name, shifts));
      s.get().rows.forEach((row, r) => row !== was[r] && row.forEach((v, c) => { if (v !== was[r]?.[c]) undone.set(`${i},${r},${c},${v}`, was[r][c]); }));
    });
    const revert = () => others.forEach((s, i) => s.rewrite((d) => {
      let changed = false;
      const out = d.rows.map((row, r) => { const back = row.map((v, c) => undone.get(`${i},${r},${c},${v}`) ?? v); if (back.every((v, c) => v === row[c])) return row; changed = true; return back; });
      return changed ? { ...d, rows: out } : d;
    }));
    apply(); store.set(next, { undo: revert, redo: apply }); api.current?.focus();
  };
  const moveTab = (id, by) => { const at = tabs.findIndex((t) => t.id === id), next = tabs.slice(); next.splice(at + by, 0, ...next.splice(at, 1)); changeTabs(next); };
  const removeTab = (id) => { const at = tabs.findIndex((t) => t.id === id), next = tabs.filter((t) => t.id !== id); setDeleted({ tab: tabs[at], at }); changeTabs(next); open(next[Math.min(at, next.length - 1)].id); };
  const restore = () => { const next = tabs.slice(); next.splice(deleted.at, 0, { ...deleted.tab, name: uniqueName(tabs, deleted.tab.name) }); changeTabs(next); open(deleted.tab.id); setDeleted(null); };
  const keys = (e) => {
    // Alt, not Ctrl: browsers keep Ctrl+PageUp and Ctrl+PageDown for their own tabs.
    if (!e.altKey || (e.key !== "PageUp" && e.key !== "PageDown")) return;
    e.preventDefault(); e.stopPropagation(); const at = tabs.findIndex((t) => t.id === tab.id); open(tabs[(at + (e.key === "PageDown" ? 1 : -1) + tabs.length) % tabs.length].id);
  };

  useEffect(() => { live.here(tab.id, sel.ar, sel.ac); }, [tab.id, sel.ar, sel.ac, live.state.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = useMemo(() => hiddenRows(data, store.evaluator()), [data.rows, data.filter, data.fmt, data.hidRows]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownRows = () => { const r = rangeOf(sel); return r.r2 - r.r1 + 1 - hidden.filter((h) => h >= r.r1 && h <= r.r2).length; };
  const [context, setContext] = useState(null);
  const closeContext = useCallback(() => { setContext(null); api.current?.focus(); }, []);
  const toggleFilter = () => {
    const d = store.get();
    if (d.filter) { store.set({ ...d, filter: null }); api.current?.focus(); return; }
    const { rMax, cMax } = usedBounds(d), picked = rangeOf(sel);
    if (rMax < 0) { api.current?.focus(); return; } // nothing to filter yet, so no buttons on empty columns
    const from = picked.r1 !== picked.r2 || picked.c1 !== picked.c2 ? picked : { r1: 0, c1: 0, r2: Math.max(rMax, 0), c2: Math.max(cMax, 0) };
    const r2 = Math.min(from.r2, Math.max(rMax, from.r1));
    store.set({ ...d, filter: { r1: from.r1, c1: from.c1, r2, c2: Math.min(from.c2, Math.max(cMax, from.c1)), hide: {} } });
    api.current?.focus();
  };

  const range = rangeOf(sel), rows = range.r2 - range.r1 + 1, cols = range.c2 - range.c1 + 1;
  /** What a right click offers: clipboard first, then rows and columns. */
  const contextItems = () => {
    const shown = shownRows(), many = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
    const copy = () => navigator.clipboard?.writeText(rangeToTsv(store.get(), range, hidden)).catch(() => {});
    const rowItems = [
      [`Insert ${many(shown, "row")} above`, () => reshape((d) => insertRows(d, range.r1, shown), [["r", range.r1, shown]])],
      [`Insert ${many(shown, "row")} below`, () => reshape((d) => insertRows(d, range.r2 + 1, shown), [["r", range.r2 + 1, shown]])],
      [`Delete ${many(shown, "row")}`, () => { reshape((d) => deleteShownRows(d, range.r1, range.r2, hidden), Array.from({ length: rows }, (_, i) => range.r2 - i).filter((r) => !hidden.includes(r)).map((r) => ["r", r, -1])); moveSel(range.r1, sel.ac); }, !shown],
    ];
    const columnItems = [
      [`Insert ${many(cols, "column")} left`, () => reshape((d) => insertCols(d, range.c1, cols), [["c", range.c1, cols]])],
      [`Insert ${many(cols, "column")} right`, () => reshape((d) => insertCols(d, range.c2 + 1, cols), [["c", range.c2 + 1, cols]])],
      [`Delete ${many(cols, "column")}`, () => { reshape((d) => deleteCols(d, range.c1, cols), [["c", range.c1, -cols]]); moveSel(sel.ar, range.c1); }],
    ];
    return [
      ["Cut", () => { copy()?.then(() => act((d) => clearRange(d, range, hidden))); }],
      ["Copy", () => { copy(); }],
      ["Paste", () => { navigator.clipboard?.readText().then((text) => { const res = pasteText(store.get(), range.r1, range.c1, text, hidden); if (res) store.set(res.data); }).catch(() => {}); }],
      ["Clear contents", () => act((d) => clearRange(d, range, hidden))],
      ...(context.kind !== "column" ? [null, ...rowItems] : []),
      ...(context.kind !== "row" ? [null, ...columnItems] : []),
    ];
  };
  const cur = data.fmt[keyOf(sel.ar, sel.ac)] || {};
  const act = (fn) => { store.set(fn(store.get())); api.current?.focus(); };
  const closeMenu = (e) => { const d = e.currentTarget.closest("details"); if (d) d.open = false; };
  const run = (fn) => (e) => { closeMenu(e); fn(); api.current?.focus(); };
  const moveSel = (r, c) => setSel({ ar: r, ac: c, fr: r, fc: c });
  const change = (patch) => act((d) => ({ ...d, ...patch }));
  const hideRows = () => {
    const d = store.get(), gone = Array.from({ length: rows }, (_, i) => range.r1 + i);
    change({ hidRows: [...new Set([...(d.hidRows ?? []), ...gone])].sort((a, b) => a - b) }); moveSel(Math.min(range.r2 + 1, d.nRows - 1), sel.ac);
  };
  const hideCols = () => {
    const d = store.get(), gone = Array.from({ length: cols }, (_, i) => range.c1 + i), all = [...new Set([...(d.hidCols ?? []), ...gone])].sort((a, b) => a - b);
    if (all.length >= d.nCols) return;
    change({ hidCols: all }); moveSel(sel.ar, range.c2 + 1 < d.nCols ? range.c2 + 1 : Math.max(0, range.c1 - 1));
  };
  const freeze = (patch) => act((d) => { const next = { ...d, ...patch }; return { ...next, frozen: next.frozenRows > 0 }; });
  const merged = (data.merges ?? []).some((g) => overlaps(g, range));
  const decimals = (step) => act((d) => { const now = d.fmt[keyOf(sel.ar, sel.ac)]?.d ?? 2; return setFormat(d, range, { d: Math.max(0, Math.min(10, now + step)) }, hidden); });
  const dedupe = () => {
    const d = store.get(), { rMax, cMax } = usedBounds(d), from = rows * cols > 1 ? range : { r1: 0, c1: 0, r2: Math.max(rMax, 0), c2: Math.max(cMax, 0) };
    const header = from.r1 === 0 && d.frozenRows > 0, result = removeDuplicates(d, from, header);
    if (result.removed) store.set(result.data);
    setStatus({ kind: "saved", text: result.removed ? `Removed ${result.removed} duplicate row${result.removed > 1 ? "s" : ""}` : "No duplicate rows" });
  };
  /** A new tab holding one pivot formula. */
  const pivot = (formula) => addTab(setCells(newTab(tabs).data, [{ r: 0, c: 0, v: formula }]), "Pivot");
  const summary = useMemo(() => (rows * cols > 1 ? summarize(data, store.evaluator(), range, hidden) : null), [data.rows, hidden, sel.ar, sel.ac, sel.fr, sel.fc]); // eslint-disable-line react-hooks/exhaustive-deps
  const raw = rawAt(data, sel.ar, sel.ac);
  const sum = () => {
    const d = store.get();
    if (rows * cols === 1) { // start the formula and leave it open to check
      const formula = autoSum(d, sel.ar, sel.ac, store.evaluator());
      if (formula) { store.set(setCells(d, [{ r: sel.ar, c: sel.ac, v: formula }])); api.current?.focus(); } else api.current?.startEdit();
      return;
    }
    const down = rows > 1, edits = down
      ? Array.from({ length: cols }, (_, i) => ({ r: range.r2 + 1, c: range.c1 + i, v: `=SUM(${cellName(range.r1, range.c1 + i)}:${cellName(range.r2, range.c1 + i)})` }))
      : [{ r: range.r1, c: range.c2 + 1, v: `=SUM(${cellName(range.r1, range.c1)}:${cellName(range.r1, range.c2)})` }];
    act((x) => setCells(x, edits));
  };
  const downloadExcel = async () => {
    const { writeXlsx } = await import("../../pages/sheets/xlsx.js");
    download(title || "sheet", "xlsx", writeXlsx(tabs.map((t) => ({ name: t.name, data: t.store.get() }))), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  };
  const addChart = (type) => {
    const d = store.get(); if ((d.charts?.length ?? 0) >= MAX_CHARTS) return;
    const { rMax, cMax } = usedBounds(d), from = rows * cols > 1 ? range : { r1: 0, c1: 0, r2: Math.max(rMax, 0), c2: Math.max(cMax, 0) };
    const view = api.current.viewport(), beside = view.colX[Math.min(from.c2 + 1, view.colX.length - 1)] + 16;
    const x = Math.max(view.left, Math.min(beside, view.left + view.width - 456)), y = view.top + 12 + (d.charts?.length ?? 0) * 24;
    store.set({ ...d, charts: [...(d.charts ?? []), { id: crypto.randomUUID(), type, title: "", range: from, x: Math.round(x), y: Math.round(y) }] });
  };
  const moveFrom = (at, dr, dc) => {
    const r = Math.max(0, Math.min(data.nRows - 1, at.r + dr)), c = Math.max(0, Math.min(data.nCols - 1, at.c + dc));
    moveSel(r, c); api.current?.ensureVisible(r, c); api.current?.focus();
  };
  const paint = (label, prop) => <ColorPicker label={label} value={cur[prop]} onPick={(colour, done) => { act((d) => setFormat(d, range, { [prop]: colour }, hidden)); if (done) api.current?.focus(); }} />;
  const num = (n) => displayText(Number(n.toPrecision(10)));

  return (
    <section ref={app} className="docs-app sx-app" data-note={note.id} onKeyDownCapture={keys}>
      <header className="doc-header">
        <NavToggle open={navOpen} onToggle={toggleNav} />
        <a className="doc-file-mark" href="/docs" aria-label="Back to documents" onClick={(e) => { e.preventDefault(); saveRef.current(); onBack(); }}><SheetIcon /></a>
        <div className="doc-identity"><Breadcrumbs className="doc-breadcrumb" items={[{ label: "Docs", href: "/docs" }, { label: "Sheet" }]} />
          <h1><TitleInput id="sheet-title" label="Sheet name" placeholder="Untitled sheet" maxLength={SHEET_TITLE_MAX} value={title} onChange={(name) => { setTitle(name); titleRef.current = name; schedule(); live.rename(name); }} /></h1>
          <div className="doc-menus">
            <SheetMenu label="File" items={[["Save", () => { dirty.current = true; save(); }], ["Version history…", () => setHistory(true)], ["Download Excel (.xlsx)", () => void downloadExcel()], ["Print", () => printSheet(store.get(), store.evaluator(), title)], ["Rename sheet", () => document.getElementById("sheet-title")?.select()], ["Move to project…", () => setNoteDialog({ type: "move", id: note.id })], ["Delete sheet…", () => setNoteDialog({ type: "delete", id: note.id }), "danger"]]} />
            <SheetMenu label="Edit" items={[["Undo", () => store.undo()], ["Redo", () => store.redo()], ["Find and replace", () => setFinding(true)], ["Clear cells", () => act((d) => clearRange(d, range, hidden))]]} />
            <SheetMenu label="View" items={[["Freeze rows up to here", () => freeze({ frozenRows: Math.min(MAX_FROZEN_ROWS, range.r2 + 1) })], ["Freeze columns up to here", () => freeze({ frozenCols: Math.min(MAX_FROZEN_COLS, range.c2 + 1) })], ["Unfreeze", () => freeze({ frozenRows: 0, frozenCols: 0 })], ["Show hidden rows and columns", () => change({ hidRows: [], hidCols: [] })]]} />
            <SheetMenu label="Insert" items={[["Rows above", () => reshape((d) => insertRows(d, range.r1, shownRows()), [["r", range.r1, shownRows()]])], ["Columns left", () => reshape((d) => insertCols(d, range.c1, cols), [["c", range.c1, cols]])], ...CHART_TYPES.map(([id, name]) => [`${name} chart`, () => addChart(id)])]} />
            <SheetMenu label="Format" items={[["Bold", () => act((d) => setFormat(d, range, { b: true }, hidden))], ["Italic", () => act((d) => setFormat(d, range, { i: true }, hidden))], ["Underline", () => act((d) => setFormat(d, range, { u: true }, hidden))], ["Strikethrough", () => act((d) => setFormat(d, range, { s: true }, hidden))], ["Wrap text", () => act((d) => setFormat(d, range, { w: true }, hidden))]]} />
          </div></div>
        <div className="sx-toolbar" role="toolbar" aria-label="Sheet tools" onMouseDown={(e) => { if (!e.target.closest("select,summary,input")) e.preventDefault(); }}>
          <Tool label="Undo (Ctrl+Z)" onClick={() => { store.undo(); api.current?.focus(); }} disabled={!store.canUndo()}><Glyph name="undo" /></Tool>
          <Tool label="Redo (Ctrl+Y)" onClick={() => { store.redo(); api.current?.focus(); }} disabled={!store.canRedo()}><Glyph name="redo" /></Tool>
          <Tool label="Print (Ctrl+P)" onClick={() => printSheet(store.get(), store.evaluator(), title)}><Glyph name="print" /></Tool>
          <span className="sx-sep" />
          <Tool label="Format as money" pressed={cur.n === "cur"} onClick={() => act((d) => setFormat(d, range, { n: cur.n === "cur" ? null : "cur" }, hidden))}>$</Tool>
          <Tool label="Format as percent" pressed={cur.n === "pct"} onClick={() => act((d) => setFormat(d, range, { n: cur.n === "pct" ? null : "pct" }, hidden))}>%</Tool>
          <Tool label="Fewer decimal places" onClick={() => decimals(-1)}>.0</Tool>
          <Tool label="More decimal places" onClick={() => decimals(1)}>.00</Tool>
          <Select label="Number format" placeholder="123" value={cur.n || ""} onChange={(v) => act((d) => setFormat(d, range, { n: v || null }, hidden))} options={[{ value: "", label: "123" }, ...NUMBER_FORMATS.map(([value, label]) => ({ value, label }))]} />
          <span className="sx-sep" />
          <Select className="sx-font" label="Font" value={cur.ff || "sans"} onChange={(v) => act((d) => setFormat(d, range, { ff: v }, hidden))} options={FONT_OPTIONS} />
          <span className="sx-sep" />
          <SizeStepper value={String(cur.fs || 10)} min={5} max={75} onChange={(v) => act((d) => setFormat(d, range, { fs: Number(v) }, hidden))} />
          <span className="sx-sep" />
          <Tool label="Bold (Ctrl+B)" pressed={!!cur.b} onClick={() => act((d) => setFormat(d, range, { b: true }, hidden))}><b>B</b></Tool>
          <Tool label="Italic (Ctrl+I)" pressed={!!cur.i} onClick={() => act((d) => setFormat(d, range, { i: true }, hidden))}><i>I</i></Tool>
          <Tool label="Underline (Ctrl+U)" pressed={!!cur.u} onClick={() => act((d) => setFormat(d, range, { u: true }, hidden))}><u>U</u></Tool>
          <Tool label="Strikethrough" pressed={!!cur.s} onClick={() => act((d) => setFormat(d, range, { s: true }, hidden))}><s>S</s></Tool>
          {paint("Text", "fg")}
          <span className="sx-sep" />
          {paint("Fill", "bg")}
          <BordersMenu onPick={(kind, style) => { act((d) => setBorders(d, range, kind, style, hidden)); api.current?.focus(); }} />
          <Tool label={merged ? "Unmerge cells" : "Merge cells"} pressed={!!merged} disabled={!merged && rows * cols === 1} onClick={() => act((d) => (merged ? unmergeRange(d, range) : mergeRange(d, range)))}><Glyph name="merge" /></Tool>
          <span className="sx-sep" />
          <Tool label="Align left" pressed={cur.a === "l"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "l" ? null : "l" }, hidden))}><Glyph name="align-left" /></Tool>
          <Tool label="Align center" pressed={cur.a === "c"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "c" ? null : "c" }, hidden))}><Glyph name="align-center" /></Tool>
          <Tool label="Align right" pressed={cur.a === "r"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "r" ? null : "r" }, hidden))}><Glyph name="align-right" /></Tool>
          <Tool label="Wrap text" pressed={!!cur.w} onClick={() => act((d) => setFormat(d, range, { w: true }, hidden))}><Glyph name="wrap" /></Tool>
          <details className="sx-menu"><summary title="Conditional formatting and more" aria-label="Format"><Glyph name="conditional" /></summary><div className="sx-menu-panel">
            <button type="button" onClick={run(() => act((d) => setFormat(d, range, { w: true }, hidden)))}>{cur.w ? "Stop wrapping text" : "Wrap text"}</button>
            <button type="button" disabled={rows * cols === 1} onClick={run(() => act((d) => mergeRange(d, range)))}>Merge cells</button>
            <button type="button" disabled={!merged} onClick={run(() => act((d) => unmergeRange(d, range)))}>Unmerge cells</button>
            <hr />
            <button type="button" onClick={run(() => decimals(1))}>More decimal places</button>
            <button type="button" onClick={run(() => decimals(-1))}>Fewer decimal places</button>
            <hr />
            <button type="button" onClick={run(() => setDialog("rule"))}>Conditional formatting…</button>
          </div></details>
          <span className="sx-sep" />
          <Tool label="Sum the numbers" onClick={sum}><Glyph name="sum" /></Tool>
          <Tool label="Filter (Ctrl+Shift+L)" pressed={!!data.filter} onClick={toggleFilter}><Glyph name="filter" /></Tool>
          <details className="sx-menu"><summary title="Insert chart" aria-label="Chart"><Glyph name="chart" /></summary><div className="sx-menu-panel">
            {CHART_TYPES.map(([id, name]) => <button key={id} type="button" onClick={run(() => addChart(id))}>{name} chart</button>)}
            <p>Select the data first. A text first row or column becomes the labels.</p></div></details>
          <Tool label="Find and replace (Ctrl+F)" onClick={() => setFinding((v) => !v)}><Glyph name="search" /></Tool>
          <details className="sx-menu"><summary title="Data tools" aria-label="Data"><Glyph name="data" /></summary><div className="sx-menu-panel">
            <button type="button" onClick={run(() => setDialog("list"))}>Dropdown list…</button>
            <button type="button" onClick={run(() => addCheckboxes(store, range, hidden))}>Add checkboxes</button>
            {cur.ck && <button type="button" onClick={run(() => act((d) => setFormat(d, range, { ck: true }, hidden)))}>Remove checkboxes</button>}
            <button type="button" onClick={run(() => setDialog("note"))}>{cur.note ? "Edit comment…" : "Add comment…"}</button>
            <button type="button" onClick={run(() => setDialog("names"))}>Named ranges…</button>
            <button type="button" onClick={run(() => setHistory(true))}>Version history…</button>
            <button type="button" onClick={run(() => setDialog("pivot"))}>Pivot table…</button>
            <button type="button" onClick={run(dedupe)}>Remove duplicate rows</button>
            <button type="button" onClick={run(() => act((d) => splitColumn(d, range)))}>Split text into columns</button>
            <hr />
            <button type="button" disabled={range.r2 >= MAX_FROZEN_ROWS} onClick={run(() => freeze({ frozenRows: range.r2 + 1 }))}>Freeze up to row {range.r2 + 1}</button>
            <button type="button" disabled={range.c2 >= MAX_FROZEN_COLS} onClick={run(() => freeze({ frozenCols: range.c2 + 1 }))}>Freeze up to column {colName(range.c2)}</button>
            {(data.frozenRows > 0 || data.frozenCols > 0) && <button type="button" onClick={run(() => freeze({ frozenRows: 0, frozenCols: 0 }))}>Unfreeze</button>}
            <hr />
            <button type="button" onClick={run(hideRows)}>Hide {rows} row{rows > 1 ? "s" : ""}</button>
            <button type="button" onClick={run(hideCols)}>Hide {cols} column{cols > 1 ? "s" : ""}</button>
            {(data.hidRows?.length > 0 || data.hidCols?.length > 0) && <button type="button" onClick={run(() => change({ hidRows: [], hidCols: [] }))}>Show hidden rows and columns</button>}
            <hr />
            <button type="button" onClick={run(() => act((d) => sortByColumn(d, sel.ac, "asc", undefined, store.evaluator())))}>Sort column {cellName(0, sel.ac).replace(/\d+/, "")} A to Z</button>
            <button type="button" onClick={run(() => act((d) => sortByColumn(d, sel.ac, "desc", undefined, store.evaluator())))}>Sort column {cellName(0, sel.ac).replace(/\d+/, "")} Z to A</button>
            <p>{data.frozenRows ? "Frozen rows stay in place." : "Freeze a heading row to keep it out of the sort."}</p>
            <hr />
            <button type="button" onClick={run(() => { reshape((d) => insertRows(d, range.r1, shownRows()), [["r", range.r1, shownRows()]]); })}>Insert {shownRows()} row{shownRows() > 1 ? "s" : ""} above</button>
            <button type="button" onClick={run(() => { reshape((d) => insertRows(d, range.r2 + 1, shownRows()), [["r", range.r2 + 1, shownRows()]]); })}>Insert {shownRows()} row{shownRows() > 1 ? "s" : ""} below</button>
            <button type="button" disabled={!shownRows()} onClick={run(() => { reshape((d) => deleteShownRows(d, range.r1, range.r2, hidden), Array.from({ length: rows }, (_, i) => range.r2 - i).filter((r) => !hidden.includes(r)).map((r) => ["r", r, -1])); moveSel(range.r1, sel.ac); })}>Delete {shownRows()} row{shownRows() > 1 ? "s" : ""}</button>
            <hr />
            <button type="button" onClick={run(() => { reshape((d) => insertCols(d, range.c1, cols), [["c", range.c1, cols]]); })}>Insert {cols} column{cols > 1 ? "s" : ""} left</button>
            <button type="button" onClick={run(() => { reshape((d) => insertCols(d, range.c2 + 1, cols), [["c", range.c2 + 1, cols]]); })}>Insert {cols} column{cols > 1 ? "s" : ""} right</button>
            <button type="button" onClick={run(() => { reshape((d) => deleteCols(d, range.c1, cols), [["c", range.c1, -cols]]); moveSel(sel.ar, range.c1); })}>Delete {cols} column{cols > 1 ? "s" : ""}</button>
            <p>Cell references in formulas are updated when rows or columns move.</p></div></details>
        </div>
        <div className="doc-header-actions">
          <span className={`sx-saved is-${status.kind}`} role="status" aria-live="polite" id="sheet-save-status">{status.text}</span>
          <LiveMenu note={note} live={live} book={book} />
          <details className="sx-menu sx-export"><summary className="doc-save-button">Export</summary><div className="sx-menu-panel">
            <button type="button" onClick={run(() => { void downloadExcel(); })}>Excel (.xlsx), all tabs</button>
            <button type="button" onClick={run(() => download(title || "sheet", "csv", exportCsvText(store.get(), store.evaluator()), "text/csv;charset=utf-8"))}>CSV, this tab</button>
            <button type="button" onClick={run(() => printSheet(store.get(), store.evaluator(), title))}>Print or save as PDF</button>
            <button type="button" onClick={run(() => printSheet(store.get(), store.evaluator(), title, { landscape: true }))}>Print sideways</button>
            <button type="button" onClick={run(() => printSheet(store.get(), store.evaluator(), title, { gridlines: false }))}>Print without gridlines</button>
          </div></details>
          <button type="button" className="doc-save-button" onClick={() => { dirty.current = true; save(); }}>Save</button></div>
      </header>
      <div className="sx-fx"><span className="sx-addr" aria-label="Active cell">{cellName(sel.ar, sel.ac)}</span><span className="sx-fx-mark" aria-hidden="true">fx</span><FxBar key={draft ? "draft" : tab.id} inputRef={fx} pointRef={pointRef} store={home ? home.store : store} cell={draft ? { r: draft.r, c: draft.c } : { r: sel.ar, c: sel.ac }} raw={draft ? draft.text : raw} initial={draft?.text} onMove={draft ? endDraft : moveFrom} onDone={endDraft} /></div>
      {finding && <FindBar key={tab.id} store={store} sel={sel} onGo={(h) => { moveSel(h.r, h.c); api.current?.ensureVisible(h.r, h.c); }} onClose={() => { setFinding(false); api.current?.focus(); }} />}
      {context && <CellMenu at={context} items={contextItems()} onClose={closeContext} />}
      <div className="sx-wrap">{live.state.kind === "connecting" && <div className="sx-connecting" role="status">Connecting to the shared sheet…</div>}<SheetGrid key={tab.id} pointPrefix={home && home !== tab ? `${quoteSheet(tab.name)}!` : ""} store={store} sel={sel} setSel={setSel} apiRef={api} pointRef={pointRef} onFind={() => setFinding(true)} onFilter={toggleFilter} onMenu={setContext}
        onDraft={(text) => { if (fx.current) fx.current.value = text ?? rawAt(store.get(), sel.ar, sel.ac); }}>
        <Peers people={live.people} tabId={tab.id} view={live.people.length ? api.current?.viewport() : null} />
        {(data.charts ?? []).map((chart) => <ChartCard key={chart.id} chart={chart} store={store} onRemoved={() => api.current?.focus()} />)}
      </SheetGrid></div>
      <TabStrip tabs={tabs} active={tab.id} onSelect={pick} keepFocus={() => !!draft || !!pointRef.current?.canPoint()} onAdd={() => addTab()} onRename={rename} onDuplicate={duplicate} onDelete={removeTab} onMove={moveTab} deleted={deleted} onRestore={restore} />
      {noteDialog && <NoteDialog dialog={noteDialog} setDialog={setNoteDialog} onDeleted={onBack} />}
      {history && <VersionsDialog noteId={note.id} onRestore={restoreVersion} onKeep={keepCurrent} onClose={() => { setHistory(false); api.current?.focus(); }} />}
      {dialog && <SheetDialog kind={dialog} store={store} tab={tab} tabs={tabs} sel={sel} range={range} hidden={hidden} onPivot={pivot} onClose={() => { setDialog(null); api.current?.focus(); }} />}
      <footer className="sx-status">
        <span>{summary ? (summary.count ? `Sum ${num(summary.sum)} · Average ${num(summary.average)} · Count ${summary.count}` : `${rows} × ${cols} cells selected`) : "Type to edit, F2 or double-click for the cell editor"}</span>
        <span>{data.filter && hidden.length ? `Showing ${(data.filter.r2 - data.filter.r1 - hidden.length).toLocaleString()} of ${(data.filter.r2 - data.filter.r1).toLocaleString()} rows · ` : ""}{data.nRows.toLocaleString()} rows × {data.nCols} columns · max 2,000 × 250</span>
      </footer>
    </section>
  );
}
