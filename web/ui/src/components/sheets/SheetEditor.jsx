import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "./sheets.css";
import SheetGrid from "./SheetGrid.jsx";
import FormulaInput from "./FormulaInput.jsx";
import ChartCard from "./ChartCard.jsx";
import { CHART_TYPES, MAX_CHARTS } from "../../pages/sheets/charts.js";
import SheetIcon from "./SheetIcon.jsx";
import { Breadcrumbs } from "../docs/NoteDialog.jsx";
import { createSheetStore } from "../../pages/sheets/store.js";
import { fromNote, toNote, rangeOf, rawAt, setFormat, insertRows, deleteRows, insertCols, deleteCols, sortByColumn, exportCsvText, summarize, keyOf, setCells, usedBounds, autoSum, findCells, replaceAll, COLORS } from "../../pages/sheets/model.js";
import { cellName, displayText } from "../../pages/sheets/formula.js";
import { getWorkspace, update } from "../../core/workspace.js";
import { useEditorView, NavToggle } from "../docs/focus.jsx";
import { accountPlan } from "../../../../dist/features/cloud/account-session.js";
import { checkUpload, documentBytes, usageBytes, formatBytes } from "../../pages/docs/storage-limits.js";

export const SHEET_TITLE_MAX = 120, AUTOSAVE_MS = 700;

const safeFile = (t) => String(t || "sheet").replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0, 50) || "sheet";
function downloadCsv(title, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
  a.href = url; a.download = `${safeFile(title)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const bytesOf = (text) => new TextEncoder().encode(text).byteLength;

const Glyph = ({ d }) => <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg>;
const Tool = ({ label, onClick, pressed, disabled, children }) => <button type="button" className="sx-tool" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>;

/** The formula bar: shows the active cell's contents and edits them. */
function FxBar({ inputRef, pointRef, store, cell, raw, onMove }) {
  const target = useRef(null);
  useEffect(() => { const input = inputRef.current; if (input && document.activeElement !== input) input.value = raw; }, [inputRef, cell.r, cell.c, raw]);
  const commit = () => {
    const at = target.current, input = inputRef.current; if (!at) return;
    if (input.value !== rawAt(store.get(), at.r, at.c)) store.set(setCells(store.get(), [{ ...at, v: input.value }]));
  };
  return <FormulaInput inputRef={inputRef} pointRef={pointRef} className="sx-fx-text" aria-label="Cell contents" maxLength={5000}
    onFocus={() => { target.current = { r: cell.r, c: cell.c }; }}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); commit(); const at = target.current, back = e.shiftKey ? -1 : 1; onMove(at, e.key === "Enter" ? back : 0, e.key === "Tab" ? back : 0); }
      else if (e.key === "Escape") { e.preventDefault(); const at = target.current; inputRef.current.value = rawAt(store.get(), at.r, at.c); onMove(at, 0, 0); }
    }}
    onBlur={() => { commit(); target.current = null; }} />;
}

/** Find and replace across the sheet. */
function FindBar({ store, sel, onGo, onClose }) {
  const [query, setQuery] = useState(""), [swap, setSwap] = useState(""), [note, setNote] = useState("");
  const next = () => {
    const hits = findCells(store.get(), query);
    if (!hits.length) { setNote("No matches"); return; }
    const after = hits.findIndex((h) => h.r > sel.ar || (h.r === sel.ar && h.c > sel.ac)), at = after < 0 ? 0 : after;
    setNote(`${at + 1} of ${hits.length}`); onGo(hits[at]);
  };
  const all = () => { const n = findCells(store.get(), query).length; store.set(replaceAll(store.get(), query, swap)); setNote(n ? `Replaced in ${n} cell${n > 1 ? "s" : ""}` : "No matches"); };
  return <div className="sx-find" role="search" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
    <input autoFocus aria-label="Find" placeholder="Find" value={query} onChange={(e) => { setQuery(e.target.value); setNote(""); }} onKeyDown={(e) => { if (e.key === "Enter") next(); }} />
    <input aria-label="Replace with" placeholder="Replace with" value={swap} onChange={(e) => setSwap(e.target.value)} />
    <button type="button" onClick={next} disabled={!query}>Next</button><button type="button" onClick={all} disabled={!query}>Replace all</button>
    <span role="status">{note}</span><button type="button" aria-label="Close find" onClick={onClose}>×</button>
  </div>;
}

export default function SheetEditor({ note, onBack }) {
  const [navOpen, toggleNav] = useEditorView();
  const store = useMemo(() => createSheetStore(fromNote(note)), [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useSyncExternalStore(store.subscribe, store.get);
  const [sel, setSel] = useState({ ar: 0, ac: 0, fr: 0, fc: 0 });
  const [title, setTitle] = useState(note.title ?? "");
  const [status, setStatus] = useState({ kind: "saved", text: "Saved" });
  const [finding, setFinding] = useState(false);
  const fx = useRef(null), pointRef = useRef(null);
  const app = useRef(null), api = useRef(null), timer = useRef(0), dirty = useRef(false), titleRef = useRef(title);

  // Fill exactly the space below the fixed top bar so only the grid scrolls, not the page.
  useLayoutEffect(() => {
    const fit = () => { const el = app.current; if (!el) return; window.scrollTo(0, 0); el.style.height = `${Math.max(420, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY))}px`; };
    fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
  }, []);
  const save = () => {
    clearTimeout(timer.current); if (!dirty.current) return;
    const d = store.get(), payload = toNote(d), size = bytesOf(JSON.stringify(payload));
    const current = getWorkspace().notes.find((n) => n.id === note.id);
    if (!current) { setStatus({ kind: "error", text: "Not saved: this sheet no longer exists." }); return; }
    const verdict = checkUpload(accountPlan(), usageBytes(getWorkspace()) - documentBytes(current), size);
    if (!verdict.ok) { setStatus({ kind: "error", text: `Not saved: ${verdict.reason}` }); return; }
    try {
      update((w) => { const n = w.notes.find((x) => x.id === note.id); n.kind = "sheet"; n.title = titleRef.current.trim().slice(0, SHEET_TITLE_MAX); n.rows = payload.rows; n.sheet = payload.sheet; n.body = ""; n.updatedAt = Date.now(); });
      dirty.current = false; setStatus({ kind: "saved", text: `Saved · ${formatBytes(size)}` });
    } catch (error) { setStatus({ kind: "error", text: `Not saved: ${error.message || "storage error"}` }); }
  };
  const saveRef = useRef(save); saveRef.current = save;
  const schedule = () => { dirty.current = true; setStatus({ kind: "saving", text: "Saving…" }); clearTimeout(timer.current); timer.current = setTimeout(() => saveRef.current(), AUTOSAVE_MS); };
  useEffect(() => {
    let prev = store.get();
    const unsub = store.subscribe(() => { const d = store.get(); if (d.rows !== prev.rows || d.fmt !== prev.fmt || d.widths !== prev.widths || d.frozen !== prev.frozen || d.nCols !== prev.nCols || d.charts !== prev.charts) schedule(); prev = d; });
    const flush = () => saveRef.current();
    window.addEventListener("pagehide", flush); window.addEventListener("beforeunload", flush);
    return () => { unsub(); window.removeEventListener("pagehide", flush); window.removeEventListener("beforeunload", flush); flush(); };
  }, [store]); // eslint-disable-line react-hooks/exhaustive-deps

  const range = rangeOf(sel), rows = range.r2 - range.r1 + 1, cols = range.c2 - range.c1 + 1;
  const cur = data.fmt[keyOf(sel.ar, sel.ac)] || {};
  const act = (fn) => { store.set(fn(store.get())); api.current?.focus(); };
  const closeMenu = (e) => { const d = e.currentTarget.closest("details"); if (d) d.open = false; };
  const run = (fn) => (e) => { closeMenu(e); fn(); api.current?.focus(); };
  const moveSel = (r, c) => setSel({ ar: r, ac: c, fr: r, fc: c });
  const summary = useMemo(() => (rows * cols > 1 ? summarize(data, store.evaluator(), range) : null), [data.rows, sel.ar, sel.ac, sel.fr, sel.fc]); // eslint-disable-line react-hooks/exhaustive-deps
  const raw = rawAt(data, sel.ar, sel.ac);
  const sum = () => {
    const d = store.get();
    if (rows * cols === 1) { // start the formula and leave it open to check
      const formula = autoSum(d, sel.ar, sel.ac);
      if (formula) { store.set(setCells(d, [{ r: sel.ar, c: sel.ac, v: formula }])); api.current?.focus(); } else api.current?.startEdit();
      return;
    }
    const down = rows > 1, edits = down
      ? Array.from({ length: cols }, (_, i) => ({ r: range.r2 + 1, c: range.c1 + i, v: `=SUM(${cellName(range.r1, range.c1 + i)}:${cellName(range.r2, range.c1 + i)})` }))
      : [{ r: range.r1, c: range.c2 + 1, v: `=SUM(${cellName(range.r1, range.c1)}:${cellName(range.r1, range.c2)})` }];
    act((x) => setCells(x, edits));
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
  const paint = (label, prop) => <select className="sx-select sx-color" aria-label={label} title={label} value={cur[prop] || ""} onChange={(e) => act((d) => setFormat(d, range, { [prop]: e.target.value || null }))}>
    <option value="">{label}</option>{COLORS.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select>;
  const num = (n) => displayText(Number(n.toPrecision(10)));

  return (
    <section ref={app} className="docs-app sx-app" data-note={note.id}>
      <header className="doc-header">
        <NavToggle open={navOpen} onToggle={toggleNav} />
        <a className="doc-file-mark" href="/docs" aria-label="Back to documents" onClick={(e) => { e.preventDefault(); saveRef.current(); onBack(); }}><SheetIcon /></a>
        <div className="doc-identity"><Breadcrumbs className="doc-breadcrumb" items={[{ label: "Docs", href: "/docs" }, { label: "Sheet" }]} />
          <input className="sx-title" aria-label="Sheet title" placeholder="Untitled sheet" maxLength={SHEET_TITLE_MAX} value={title} onChange={(e) => { setTitle(e.target.value); titleRef.current = e.target.value; schedule(); }} /></div>
        <div className="sx-toolbar" role="toolbar" aria-label="Sheet tools" onMouseDown={(e) => { if (!e.target.closest("select,summary")) e.preventDefault(); }}>
          <Tool label="Undo (Ctrl+Z)" onClick={() => { store.undo(); api.current?.focus(); }} disabled={!store.canUndo()}><Glyph d="M6 4 3 7l3 3M3 7h6a4 4 0 0 1 0 8H7" /></Tool>
          <Tool label="Redo (Ctrl+Y)" onClick={() => { store.redo(); api.current?.focus(); }} disabled={!store.canRedo()}><Glyph d="m10 4 3 3-3 3M13 7H7a4 4 0 0 0 0 8h2" /></Tool>
          <span className="sx-sep" />
          <Tool label="Bold (Ctrl+B)" pressed={!!cur.b} onClick={() => act((d) => setFormat(d, range, { b: true }))}><b>B</b></Tool>
          <Tool label="Italic (Ctrl+I)" pressed={!!cur.i} onClick={() => act((d) => setFormat(d, range, { i: true }))}><i>I</i></Tool>
          <Tool label="Underline (Ctrl+U)" pressed={!!cur.u} onClick={() => act((d) => setFormat(d, range, { u: true }))}><u>U</u></Tool>
          <Tool label="Strikethrough" pressed={!!cur.s} onClick={() => act((d) => setFormat(d, range, { s: true }))}><s>S</s></Tool>
          <Tool label="Borders" pressed={!!cur.bd} onClick={() => act((d) => setFormat(d, range, { bd: true }))}><Glyph d="M2 2h12v12H2zM8 2v12M2 8h12" /></Tool>
          {paint("Text", "fg")}{paint("Fill", "bg")}
          <Tool label="Align left" pressed={cur.a === "l"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "l" ? null : "l" }))}><Glyph d="M2 3h12M2 7h8M2 11h12M2 15h8" /></Tool>
          <Tool label="Align center" pressed={cur.a === "c"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "c" ? null : "c" }))}><Glyph d="M2 3h12M4 7h8M2 11h12M4 15h8" /></Tool>
          <Tool label="Align right" pressed={cur.a === "r"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "r" ? null : "r" }))}><Glyph d="M2 3h12M6 7h8M2 11h12M6 15h8" /></Tool>
          <select className="sx-select" aria-label="Number format" value={cur.n || ""} onChange={(e) => act((d) => setFormat(d, range, { n: e.target.value || null }))}>
            <option value="">General</option><option value="num">Number 1,234.50</option><option value="cur">Currency $</option><option value="pct">Percent %</option></select>
          <span className="sx-sep" />
          <label className="sx-check"><input type="checkbox" checked={data.frozen} onChange={(e) => { store.set({ ...store.get(), frozen: e.target.checked }); api.current?.focus(); }} /> Freeze row 1</label>
          <span className="sx-sep" />
          <Tool label="Sum the numbers" onClick={sum}>Σ</Tool>
          <details className="sx-menu"><summary>Chart</summary><div className="sx-menu-panel">
            {CHART_TYPES.map(([id, name]) => <button key={id} type="button" onClick={run(() => addChart(id))}>{name} chart</button>)}
            <p>Select the data first. A text first row or column becomes the labels.</p></div></details>
          <Tool label="Find and replace (Ctrl+F)" onClick={() => setFinding((v) => !v)}><Glyph d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm4-1 3 3" /></Tool>
          <details className="sx-menu"><summary>Data</summary><div className="sx-menu-panel">
            <button type="button" onClick={run(() => act((d) => sortByColumn(d, sel.ac, "asc")))}>Sort column {cellName(0, sel.ac).replace(/\d+/, "")} A to Z</button>
            <button type="button" onClick={run(() => act((d) => sortByColumn(d, sel.ac, "desc")))}>Sort column {cellName(0, sel.ac).replace(/\d+/, "")} Z to A</button>
            <p>{data.frozen ? "Row 1 stays in place." : "Turn on Freeze row 1 to keep it out of the sort."}</p>
            <hr />
            <button type="button" onClick={run(() => { act((d) => insertRows(d, range.r1, rows)); })}>Insert {rows} row{rows > 1 ? "s" : ""} above</button>
            <button type="button" onClick={run(() => { act((d) => insertRows(d, range.r2 + 1, rows)); })}>Insert {rows} row{rows > 1 ? "s" : ""} below</button>
            <button type="button" onClick={run(() => { act((d) => deleteRows(d, range.r1, rows)); moveSel(range.r1, sel.ac); })}>Delete {rows} row{rows > 1 ? "s" : ""}</button>
            <hr />
            <button type="button" onClick={run(() => { act((d) => insertCols(d, range.c1, cols)); })}>Insert {cols} column{cols > 1 ? "s" : ""} left</button>
            <button type="button" onClick={run(() => { act((d) => insertCols(d, range.c2 + 1, cols)); })}>Insert {cols} column{cols > 1 ? "s" : ""} right</button>
            <button type="button" onClick={run(() => { act((d) => deleteCols(d, range.c1, cols)); moveSel(sel.ar, range.c1); })}>Delete {cols} column{cols > 1 ? "s" : ""}</button>
            <p>Cell references in formulas are updated when rows or columns move.</p></div></details>
        </div>
        <div className="doc-header-actions">
          <span className={`sx-saved is-${status.kind}`} role="status" aria-live="polite" id="sheet-save-status">{status.text}</span>
          <button className="doc-save-button" type="button" onClick={() => downloadCsv(title || "sheet", exportCsvText(store.get()))}>Export CSV</button></div>
      </header>
      <div className="sx-fx"><span className="sx-addr" aria-label="Active cell">{cellName(sel.ar, sel.ac)}</span><span className="sx-fx-mark" aria-hidden="true">fx</span><FxBar inputRef={fx} pointRef={pointRef} store={store} cell={{ r: sel.ar, c: sel.ac }} raw={raw} onMove={moveFrom} /></div>
      {finding && <FindBar store={store} sel={sel} onGo={(h) => { moveSel(h.r, h.c); api.current?.ensureVisible(h.r, h.c); }} onClose={() => { setFinding(false); api.current?.focus(); }} />}
      <div className="sx-wrap"><SheetGrid store={store} sel={sel} setSel={setSel} apiRef={api} pointRef={pointRef} onFind={() => setFinding(true)}
        onDraft={(text) => { if (fx.current) fx.current.value = text ?? rawAt(store.get(), sel.ar, sel.ac); }}>
        {(data.charts ?? []).map((chart) => <ChartCard key={chart.id} chart={chart} store={store} onRemoved={() => api.current?.focus()} />)}
      </SheetGrid></div>
      <footer className="sx-status">
        <span>{summary ? (summary.count ? `Sum ${num(summary.sum)} · Average ${num(summary.average)} · Count ${summary.count}` : `${rows} × ${cols} cells selected`) : "Type to edit, F2 or double-click for the cell editor"}</span>
        <span>{data.nRows.toLocaleString()} rows × {data.nCols} columns · max 5,000 rows</span>
      </footer>
    </section>
  );
}
