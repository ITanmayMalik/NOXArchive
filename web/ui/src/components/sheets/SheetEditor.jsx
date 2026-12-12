import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "./sheets.css";
import SheetGrid from "./SheetGrid.jsx";
import SheetIcon from "./SheetIcon.jsx";
import { Breadcrumbs } from "../docs/NoteDialog.jsx";
import { createSheetStore } from "../../pages/sheets/store.js";
import { fromNote, toNote, rangeOf, rawAt, setFormat, insertRows, deleteRows, insertCols, deleteCols, sortByColumn, exportCsvText, summarize, keyOf } from "../../pages/sheets/model.js";
import { cellName, displayText } from "../../pages/sheets/formula.js";
import { getWorkspace, update } from "../../core/workspace.js";
import { accountPlan } from "../../../../dist/features/cloud/account-session.js";
import { checkUpload, documentBytes, usageBytes, formatBytes } from "../../pages/docs/storage-limits.js";

export const SHEET_TITLE_MAX = 120, AUTOSAVE_MS = 700;

// Legacy CSS keys the document chrome off body[data-view="note"]; hold it while a sheet is open (same trick as DocEditor).
function useNoteView() {
  useEffect(() => {
    const set = () => { if (document.body.dataset.view !== "note") document.body.dataset.view = "note"; };
    const observer = new MutationObserver(set); set(); observer.observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
    return () => { observer.disconnect(); document.body.dataset.view = "docs"; };
  }, []);
}

const safeFile = (t) => String(t || "sheet").replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0, 50) || "sheet";
function downloadCsv(title, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
  a.href = url; a.download = `${safeFile(title)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const bytesOf = (text) => new TextEncoder().encode(text).byteLength;

const Glyph = ({ d }) => <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg>;
const Tool = ({ label, onClick, pressed, disabled, children }) => <button type="button" className="sx-tool" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>;

export default function SheetEditor({ note, onBack }) {
  useNoteView();
  const store = useMemo(() => createSheetStore(fromNote(note)), [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useSyncExternalStore(store.subscribe, store.get);
  const [sel, setSel] = useState({ ar: 0, ac: 0, fr: 0, fc: 0 });
  const [title, setTitle] = useState(note.title ?? "");
  const [status, setStatus] = useState({ kind: "saved", text: "Saved" });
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
    const unsub = store.subscribe(() => { const d = store.get(); if (d.rows !== prev.rows || d.fmt !== prev.fmt || d.widths !== prev.widths || d.frozen !== prev.frozen || d.nCols !== prev.nCols) schedule(); prev = d; });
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
  const num = (n) => displayText(Number(n.toPrecision(10)));

  return (
    <section ref={app} className="docs-app sx-app" data-note={note.id}>
      <header className="doc-header">
        <a className="doc-file-mark" href="#/docs" aria-label="Back to documents" onClick={(e) => { e.preventDefault(); saveRef.current(); onBack(); }}><SheetIcon /></a>
        <div className="doc-identity"><Breadcrumbs className="doc-breadcrumb" items={[{ label: "Docs", href: "#/docs" }, { label: "Sheet" }]} />
          <input className="sx-title" aria-label="Sheet title" placeholder="Untitled sheet" maxLength={SHEET_TITLE_MAX} value={title} onChange={(e) => { setTitle(e.target.value); titleRef.current = e.target.value; schedule(); }} /></div>
        <div className="doc-header-actions">
          <span className={`sx-saved is-${status.kind}`} role="status" aria-live="polite" id="sheet-save-status">{status.text}</span>
          <button className="doc-save-button" type="button" onClick={() => downloadCsv(title || "sheet", exportCsvText(store.get()))}>Export CSV</button></div>
      </header>
      <div className="sx-toolbar" role="toolbar" aria-label="Sheet tools" onMouseDown={(e) => { if (!e.target.closest("select,summary")) e.preventDefault(); }}>
        <Tool label="Undo (Ctrl+Z)" onClick={() => { store.undo(); api.current?.focus(); }} disabled={!store.canUndo()}><Glyph d="M6 4 3 7l3 3M3 7h6a4 4 0 0 1 0 8H7" /></Tool>
        <Tool label="Redo (Ctrl+Y)" onClick={() => { store.redo(); api.current?.focus(); }} disabled={!store.canRedo()}><Glyph d="m10 4 3 3-3 3M13 7H7a4 4 0 0 0 0 8h2" /></Tool>
        <span className="sx-sep" />
        <Tool label="Bold (Ctrl+B)" pressed={!!cur.b} onClick={() => act((d) => setFormat(d, range, { b: true }))}><b>B</b></Tool>
        <Tool label="Italic (Ctrl+I)" pressed={!!cur.i} onClick={() => act((d) => setFormat(d, range, { i: true }))}><i>I</i></Tool>
        <Tool label="Align left" pressed={cur.a === "l"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "l" ? null : "l" }))}><Glyph d="M2 3h12M2 7h8M2 11h12M2 15h8" /></Tool>
        <Tool label="Align center" pressed={cur.a === "c"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "c" ? null : "c" }))}><Glyph d="M2 3h12M4 7h8M2 11h12M4 15h8" /></Tool>
        <Tool label="Align right" pressed={cur.a === "r"} onClick={() => act((d) => setFormat(d, range, { a: cur.a === "r" ? null : "r" }))}><Glyph d="M2 3h12M6 7h8M2 11h12M6 15h8" /></Tool>
        <select className="sx-select" aria-label="Number format" value={cur.n || ""} onChange={(e) => act((d) => setFormat(d, range, { n: e.target.value || null }))}>
          <option value="">General</option><option value="num">Number 1,234.50</option><option value="cur">Currency $</option><option value="pct">Percent %</option></select>
        <span className="sx-sep" />
        <label className="sx-check"><input type="checkbox" checked={data.frozen} onChange={(e) => { store.set({ ...store.get(), frozen: e.target.checked }); api.current?.focus(); }} /> Freeze header row</label>
        <span className="sx-sep" />
        <details className="sx-menu"><summary>Rows &amp; columns</summary><div className="sx-menu-panel">
          <button type="button" onClick={run(() => { act((d) => insertRows(d, range.r1, rows)); })}>Insert {rows} row{rows > 1 ? "s" : ""} above</button>
          <button type="button" onClick={run(() => { act((d) => insertRows(d, range.r2 + 1, rows)); })}>Insert {rows} row{rows > 1 ? "s" : ""} below</button>
          <button type="button" onClick={run(() => { act((d) => deleteRows(d, range.r1, rows)); moveSel(range.r1, sel.ac); })}>Delete {rows} row{rows > 1 ? "s" : ""}</button>
          <hr />
          <button type="button" onClick={run(() => { act((d) => insertCols(d, range.c1, cols)); })}>Insert {cols} column{cols > 1 ? "s" : ""} left</button>
          <button type="button" onClick={run(() => { act((d) => insertCols(d, range.c2 + 1, cols)); })}>Insert {cols} column{cols > 1 ? "s" : ""} right</button>
          <button type="button" onClick={run(() => { act((d) => deleteCols(d, range.c1, cols)); moveSel(sel.ar, range.c1); })}>Delete {cols} column{cols > 1 ? "s" : ""}</button>
          <p>Cell references in formulas are updated when rows or columns move.</p></div></details>
        <details className="sx-menu"><summary>Sort column {cellName(0, sel.ac).replace(/\d+/, "")}</summary><div className="sx-menu-panel">
          <button type="button" onClick={run(() => act((d) => sortByColumn(d, sel.ac, "asc")))}>Sort A to Z</button>
          <button type="button" onClick={run(() => act((d) => sortByColumn(d, sel.ac, "desc")))}>Sort Z to A</button>
          <p>{data.frozen ? "Row 1 stays in place." : "Turn on Freeze header row to keep row 1 out of the sort."}</p></div></details>
      </div>
      <div className="sx-fx"><span className="sx-addr" aria-label="Active cell">{cellName(sel.ar, sel.ac)}</span><span className="sx-fx-mark" aria-hidden="true">fx</span><div className="sx-fx-text" aria-label="Cell contents">{raw}</div></div>
      <div className="sx-wrap"><SheetGrid store={store} sel={sel} setSel={setSel} apiRef={api} /></div>
      <footer className="sx-status">
        <span>{summary ? (summary.count ? `Sum ${num(summary.sum)} · Average ${num(summary.average)} · Count ${summary.count}` : `${rows} × ${cols} cells selected`) : "Type to edit, F2 or double-click for the cell editor"}</span>
        <span>{data.nRows.toLocaleString()} rows × {data.nCols} columns · max 5,000 rows</span>
      </footer>
    </section>
  );
}
