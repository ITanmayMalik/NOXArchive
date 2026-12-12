import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { colName, cellName, displayText, isError, MAX_ROWS, MAX_TEXT } from "../../pages/sheets/formula.js";
import { setCells, clearRange, setFormat, rangeOf, rawAt, colWidth, rangeToTsv, pasteText, keyOf, usedBounds, GROW_STEP, MIN_COL_WIDTH, MAX_COL_WIDTH } from "../../pages/sheets/model.js";

export const ROW_H = 24, HEAD_H = 26, GUTTER = 52, OVER_R = 8, OVER_C = 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** One painted cell. Primitive props only, so React.memo skips every cell whose text and style did not change. */
const Cell = memo(function Cell({ top, left, width, text, a, b, i, num, err }) {
  return <div className={`sx-cell${num ? " is-num" : ""}${err ? " is-err" : ""}${b ? " is-b" : ""}${i ? " is-i" : ""}`} data-a={a} style={{ top, left, width }} title={text.length > 14 ? text : undefined}>{text}</div>;
});

/** Cell editor: uncontrolled, so typing never re-renders the grid. */
function Editor({ edit, left, top, width, onDone }) {
  const el = useRef(null), done = useRef(false);
  useLayoutEffect(() => { const input = el.current; input.value = edit.initial; input.focus(); input.setSelectionRange(input.value.length, input.value.length); }, [edit]);
  const finish = (move) => { if (done.current) return; done.current = true; onDone(el.current.value, move); };
  return <input ref={el} className="sx-editor" aria-label={`Edit ${cellName(edit.r, edit.c)}`} maxLength={MAX_TEXT} spellCheck={false} autoComplete="off" style={{ left, top, minWidth: width, height: ROW_H }}
    onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); finish({ dr: e.shiftKey ? -1 : 1, dc: 0 }); }
      else if (e.key === "Tab") { e.preventDefault(); finish({ dr: 0, dc: e.shiftKey ? -1 : 1 }); }
      else if (e.key === "Escape") { e.preventDefault(); done.current = true; onDone(null, { dr: 0, dc: 0 }); }
    }}
    onBlur={() => finish({ dr: 0, dc: 0, keepSel: true })} />;
}

/** Virtualised, keyboard-driven grid. Only visible, non-empty cells exist in the DOM. */
export default function SheetGrid({ store, sel, setSel, apiRef }) {
  const data = useSyncExternalStore(store.subscribe, store.get);
  const ev = store.evaluator();
  const { nRows, nCols, frozen, fmt } = data, base = frozen ? 1 : 0;
  const colX = useMemo(() => { const x = new Float64Array(nCols + 1); for (let c = 0; c < nCols; c++) x[c + 1] = x[c] + colWidth(data, c); return x; }, [nCols, data.widths]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalW = colX[nCols], bodyH = (nRows - base) * ROW_H;
  const root = useRef(null), scroller = useRef(null), hdrIn = useRef(null), gutIn = useRef(null), frozIn = useRef(null);
  const [view, setView] = useState({ r0: 0, r1: 40, c0: 0, c1: 14 });
  const [edit, setEdit] = useState(null);
  const latest = useRef(); latest.current = { colX, nRows, nCols, base, sel, data, edit };

  const findCol = (x) => { let lo = 0, hi = nCols - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (colX[mid] <= x) lo = mid; else hi = mid - 1; } return lo; };
  function updateView() {
    const el = scroller.current; if (!el) return;
    const st = el.scrollTop, sl = el.scrollLeft, h = el.clientHeight || 600, w = el.clientWidth || 1000;
    const next = { r0: Math.max(base, base + Math.floor(st / ROW_H) - OVER_R), r1: Math.min(nRows - 1, base + Math.ceil((st + h) / ROW_H) + OVER_R), c0: Math.max(0, findCol(sl) - OVER_C), c1: Math.min(nCols - 1, findCol(sl + w) + OVER_C) };
    setView((v) => (v.r0 === next.r0 && v.r1 === next.r1 && v.c0 === next.c0 && v.c1 === next.c1 ? v : next));
    if (next.r1 >= nRows - 3 && nRows < MAX_ROWS) store.quiet({ ...store.get(), nRows: Math.min(MAX_ROWS, nRows + GROW_STEP) });
  }
  const onScroll = () => {
    const el = scroller.current;
    if (hdrIn.current) hdrIn.current.style.transform = `translateX(${-el.scrollLeft}px)`;
    if (frozIn.current) frozIn.current.style.transform = `translateX(${-el.scrollLeft}px)`;
    if (gutIn.current) gutIn.current.style.transform = `translateY(${-el.scrollTop}px)`;
    updateView();
  };
  useLayoutEffect(updateView, [colX, nRows, base]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewFn = useRef(updateView); viewFn.current = updateView;
  useEffect(() => { const ro = new ResizeObserver(() => viewFn.current()); ro.observe(scroller.current); return () => ro.disconnect(); }, []);

  const ensureVisible = useCallback((r, c) => {
    const el = scroller.current, { colX: cx, base: b } = latest.current; if (!el) return;
    if (r >= b) { const top = (r - b) * ROW_H; if (top < el.scrollTop) el.scrollTop = top; else if (top + ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW_H - el.clientHeight; }
    if (cx[c] < el.scrollLeft) el.scrollLeft = cx[c]; else if (cx[c + 1] > el.scrollLeft + el.clientWidth) el.scrollLeft = cx[c + 1] - el.clientWidth;
  }, []);
  const select = useCallback((s) => { setSel(s); ensureVisible(s.fr, s.fc); }, [setSel, ensureVisible]);
  const startEdit = useCallback((r, c, initial) => { setEdit({ r, c, initial: initial ?? rawAt(latest.current.data, r, c) }); ensureVisible(r, c); }, [ensureVisible]);
  useImperativeHandle(apiRef, () => ({ focus: () => root.current?.focus(), startEdit: () => startEdit(latest.current.sel.ar, latest.current.sel.ac), ensureVisible }), [startEdit, ensureVisible]);

  const commitEdit = (value, move) => {
    const { r, c } = edit; setEdit(null);
    if (value !== null) store.set(setCells(store.get(), [{ r, c, v: value }]));
    if (!move.keepSel) { const nr = clamp(r + move.dr, 0, latest.current.nRows - 1), nc = clamp(c + move.dc, 0, latest.current.nCols - 1); select({ ar: nr, ac: nc, fr: nr, fc: nc }); root.current?.focus(); }
  };

  // ----- pointer -----
  const cellAt = (e) => {
    const el = scroller.current, rect = el.getBoundingClientRect(), { colX: cx, nRows: n, base: b } = latest.current;
    const x = clamp(e.clientX - rect.left + el.scrollLeft, 0, cx[cx.length - 1] - 1), y = e.clientY - rect.top + el.scrollTop;
    return { r: clamp(b + Math.floor(y / ROW_H), b, n - 1), c: findCol(x) };
  };
  const dragSelect = (start, onMove) => {
    const move = (e) => {
      const el = scroller.current, rect = el.getBoundingClientRect();
      if (e.clientY > rect.bottom) el.scrollTop += 24; else if (e.clientY < rect.top) el.scrollTop -= 24;
      if (e.clientX > rect.right) el.scrollLeft += 40; else if (e.clientX < rect.left) el.scrollLeft -= 40;
      onMove(e);
    };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); return start;
  };
  const onMouseDown = (e) => {
    if (e.button !== 0 || e.target.closest(".sx-editor")) return;
    const { nRows: n, nCols: nc, sel: s, colX: cx } = latest.current;
    const resize = e.target.closest("[data-resize]");
    if (resize) {
      e.preventDefault(); const c = Number(resize.dataset.resize), before = store.get(), startX = e.clientX, startW = colWidth(before, c);
      const move = (ev2) => store.quiet({ ...before, widths: { ...before.widths, [c]: clamp(Math.round(startW + ev2.clientX - startX), MIN_COL_WIDTH, MAX_COL_WIDTH) } });
      const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); store.checkpoint(before); };
      window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); return;
    }
    const colHead = e.target.closest("[data-col]"), rowHead = e.target.closest("[data-row]");
    if (e.target.closest(".sx-corner")) { e.preventDefault(); select({ ar: 0, ac: 0, fr: n - 1, fc: nc - 1 }); root.current.focus(); return; }
    if (colHead) {
      e.preventDefault(); const c = Number(colHead.dataset.col); select(e.shiftKey ? { ...s, fr: n - 1, fc: c } : { ar: 0, ac: c, fr: n - 1, fc: c }); root.current.focus();
      dragSelect(0, (ev2) => { const x = clamp(ev2.clientX - scroller.current.getBoundingClientRect().left + scroller.current.scrollLeft, 0, cx[cx.length - 1] - 1); setSel((p) => ({ ...p, fc: findCol(x), fr: n - 1 })); }); return;
    }
    if (rowHead) {
      e.preventDefault(); const r = Number(rowHead.dataset.row); select(e.shiftKey ? { ...s, fr: r, fc: nc - 1 } : { ar: r, ac: 0, fr: r, fc: nc - 1 }); root.current.focus();
      dragSelect(0, (ev2) => setSel((p) => ({ ...p, fr: cellAt(ev2).r, fc: nc - 1 }))); return;
    }
    const surface = e.target.closest(".sx-scroller, .sx-frozen"); if (!surface) return;
    if (surface.classList.contains("sx-scroller") && (e.clientX - surface.getBoundingClientRect().left > surface.clientWidth || e.clientY - surface.getBoundingClientRect().top > surface.clientHeight)) return; // scrollbar
    let hit;
    if (surface.classList.contains("sx-frozen")) { const rect = surface.getBoundingClientRect(), x = clamp(e.clientX - rect.left + scroller.current.scrollLeft, 0, cx[cx.length - 1] - 1); hit = { r: 0, c: findCol(x) }; } else hit = cellAt(e);
    e.preventDefault(); root.current.focus();
    select(e.shiftKey ? { ...s, fr: hit.r, fc: hit.c } : { ar: hit.r, ac: hit.c, fr: hit.r, fc: hit.c });
    dragSelect(0, (ev2) => { const h2 = cellAt(ev2); setSel((p) => (p.fr === h2.r && p.fc === h2.c ? p : { ...p, fr: h2.r, fc: h2.c })); });
  };
  const onDoubleClick = (e) => { if (e.target.closest(".sx-resize,.sx-ch,.sx-rh,.sx-corner,.sx-editor")) return; const s = latest.current.sel; startEdit(s.ar, s.ac); };

  // ----- keyboard & clipboard -----
  const onKeyDown = (e) => {
    if (edit) return;
    const { nRows: n, nCols: nc, sel: s, data: d } = latest.current, mod = e.ctrlKey || e.metaKey;
    const go = (dr, dc) => {
      e.preventDefault();
      const fr = clamp(s.fr + dr, 0, n - 1), fc = clamp(s.fc + dc, 0, nc - 1);
      select(e.shiftKey ? { ...s, fr, fc } : { ar: fr, ac: fc, fr, fc });
    };
    const page = Math.max(1, Math.floor((scroller.current?.clientHeight || 400) / ROW_H) - 1);
    if (mod) {
      const key = e.key.toLowerCase();
      if (key === "z") { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); return; }
      if (key === "y") { e.preventDefault(); store.redo(); return; }
      if (key === "b") { e.preventDefault(); store.set(setFormat(d, rangeOf(s), { b: true })); return; }
      if (key === "i") { e.preventDefault(); store.set(setFormat(d, rangeOf(s), { i: true })); return; }
      if (key === "a") { e.preventDefault(); const { rMax, cMax } = usedBounds(d); select({ ar: 0, ac: 0, fr: Math.max(rMax, 0), fc: Math.max(cMax, 0) }); return; }
      if (e.key === "Home") { e.preventDefault(); select({ ar: 0, ac: 0, fr: 0, fc: 0 }); return; }
      if (e.key === "End") { e.preventDefault(); const { rMax, cMax } = usedBounds(d); select({ ar: Math.max(rMax, 0), ac: Math.max(cMax, 0), fr: Math.max(rMax, 0), fc: Math.max(cMax, 0) }); return; }
      if (e.key.startsWith("Arrow")) { // jump to the edge of the data region
        e.preventDefault(); const dr = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0, dc = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        let r = s.fr, c = s.fc; const filled = (rr, cc) => rawAt(d, rr, cc) !== "";
        const start = filled(r, c) && filled(clamp(r + dr, 0, n - 1), clamp(c + dc, 0, nc - 1));
        for (let k = 0; k < MAX_ROWS * 4; k++) { const nr = r + dr, ncc = c + dc; if (nr < 0 || nr >= n || ncc < 0 || ncc >= nc) break; r = nr; c = ncc; if (start ? !filled(r + dr, c + dc) : filled(r, c)) break; }
        select(e.shiftKey ? { ...s, fr: r, fc: c } : { ar: r, ac: c, fr: r, fc: c }); return;
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown": return go(1, 0);
      case "ArrowUp": return go(-1, 0);
      case "ArrowRight": return go(0, 1);
      case "ArrowLeft": return go(0, -1);
      case "PageDown": return go(page, 0);
      case "PageUp": return go(-page, 0);
      case "Home": return go(0, -s.fc);
      case "End": return go(0, nc - 1 - s.fc);
      case "Tab": { e.preventDefault(); const dc = e.shiftKey ? -1 : 1, c = clamp(s.ac + dc, 0, nc - 1); select({ ar: s.ar, ac: c, fr: s.ar, fc: c }); return; }
      case "Enter": { e.preventDefault(); const r = clamp(s.ar + (e.shiftKey ? -1 : 1), 0, n - 1); select({ ar: r, ac: s.ac, fr: r, fc: s.ac }); return; }
      case "Escape": select({ ar: s.ar, ac: s.ac, fr: s.ar, fc: s.ac }); return;
      case "F2": e.preventDefault(); startEdit(s.ar, s.ac); return;
      case "Delete": case "Backspace": e.preventDefault(); store.set(clearRange(d, rangeOf(s))); return;
      default:
        if (e.key.length === 1 && !e.altKey) { e.preventDefault(); startEdit(s.ar, s.ac, e.key); }
    }
  };
  const onCopy = (e) => { if (edit) return; e.preventDefault(); const { data: d, sel: s } = latest.current; e.clipboardData.setData("text/plain", rangeToTsv(d, rangeOf(s))); };
  const onCut = (e) => { if (edit) return; onCopy(e); const { data: d, sel: s } = latest.current; store.set(clearRange(d, rangeOf(s))); };
  const onPaste = (e) => {
    if (edit) return; e.preventDefault();
    const { data: d, sel: s } = latest.current, text = e.clipboardData.getData("text/plain"); if (!text) return;
    const { r1, c1 } = rangeOf(s), res = pasteText(d, r1, c1, text); if (!res) return;
    store.set(res.data); setSel({ ar: res.range.r1, ac: res.range.c1, fr: res.range.r2, fc: res.range.c2 });
  };

  // ----- paint -----
  const cells = [], strip = [];
  const paint = (r, out, top) => {
    const row = data.rows[r], f = (c) => fmt[keyOf(r, c)];
    for (let c = view.c0; c <= Math.min(view.c1, nCols - 1); c++) {
      const raw = row?.[c], fm = f(c);
      if (!raw && !fm) continue;
      const v = raw ? ev.value(r, c) : null;
      out.push(<Cell key={c} top={top} left={colX[c]} width={colX[c + 1] - colX[c]} text={displayText(v, fm?.n)} a={fm?.a} b={fm?.b} i={fm?.i} num={typeof v === "number"} err={isError(v)} />);
    }
  };
  // Row elements are keyed by row so React reuses DOM while scrolling; cells inside are memoised.
  const rowEls = [], rowHeads = [], colHeads = [], vlines = [];
  for (let r = view.r0; r <= Math.min(view.r1, nRows - 1); r++) {
    if (r < base) continue;
    const out = []; paint(r, out, 0);
    rowEls.push(<div key={r} className="sx-row" style={{ top: (r - base) * ROW_H }}>{out}</div>);
  }
  if (frozen) paint(0, strip, 0);
  const range = rangeOf(sel), inRows = (r) => r >= range.r1 && r <= range.r2, inCols = (c) => c >= range.c1 && c <= range.c2;
  for (let r = view.r0; r <= Math.min(view.r1, nRows - 1); r++) if (r >= base) rowHeads.push(<div key={r} className={`sx-rh${inRows(r) ? " is-active" : ""}`} data-row={r} style={{ top: (r - base) * ROW_H }}>{r + 1}</div>);
  for (let c = view.c0; c <= Math.min(view.c1, nCols - 1); c++) {
    colHeads.push(<div key={c} className={`sx-ch${inCols(c) ? " is-active" : ""}`} data-col={c} style={{ left: colX[c], width: colX[c + 1] - colX[c] }}>{colName(c)}<i className="sx-resize" data-resize={c} /></div>);
    vlines.push(<i key={c} className="sx-vline" style={{ left: colX[c + 1] - 1 }} />);
  }
  const box = (r1, r2, c1, c2) => ({ left: colX[c1], width: colX[c2 + 1] - colX[c1], top: (r1 - base) * ROW_H, height: (r2 - r1 + 1) * ROW_H });
  const bodyRange = range.r2 >= base ? { ...range, r1: Math.max(range.r1, base) } : null;
  const active = { r: sel.ar, c: sel.ac }, activeFrozen = frozen && active.r === 0;
  const editorBox = edit && { left: colX[edit.c], top: (edit.r - base) * ROW_H, width: colX[edit.c + 1] - colX[edit.c] };
  const editorEl = edit && <Editor key={`${edit.r},${edit.c}`} edit={edit} left={editorBox.left} top={frozen && edit.r === 0 ? 0 : editorBox.top} width={editorBox.width} onDone={commitEdit} />;
  const gridStyle = { gridTemplateColumns: `${GUTTER}px minmax(0,1fr)`, gridTemplateRows: frozen ? `${HEAD_H}px ${ROW_H}px minmax(0,1fr)` : `${HEAD_H}px minmax(0,1fr)` };

  return (
    <div ref={root} className="sx-grid" role="grid" aria-label="Spreadsheet" aria-rowcount={nRows} aria-colcount={nCols} aria-multiselectable="true" tabIndex={0} style={gridStyle}
      onMouseDown={onMouseDown} onDoubleClick={onDoubleClick} onKeyDown={onKeyDown} onCopy={onCopy} onCut={onCut} onPaste={onPaste}>
      <div className="sx-corner" aria-label="Select all" />
      <div className="sx-colhead"><div ref={hdrIn} className="sx-inner" style={{ width: totalW, height: HEAD_H }}>{colHeads}</div></div>
      {frozen && <div className="sx-rh sx-fgut" data-row={0}>1</div>}
      {frozen && <div className="sx-frozen"><div ref={frozIn} className="sx-inner" style={{ width: totalW, height: ROW_H }}>
        {vlines}{strip}
        {range.r1 === 0 && (range.r2 !== 0 || range.c1 !== range.c2) && <div className="sx-range" style={{ ...box(0, 0, range.c1, range.c2), top: 0, height: ROW_H }} />}
        {activeFrozen && <div className="sx-active" style={{ ...box(0, 0, active.c, active.c), top: 0, height: ROW_H }} />}
        {edit && edit.r === 0 && editorEl}
      </div></div>}
      <div className="sx-gutter"><div ref={gutIn} className="sx-inner" style={{ height: bodyH }}>{rowHeads}</div></div>
      <div ref={scroller} className="sx-scroller" onScroll={onScroll}>
        <div className="sx-canvas" style={{ width: totalW, height: bodyH }}>
          {vlines}{rowEls}
          {bodyRange && (range.r1 !== range.r2 || range.c1 !== range.c2) && <div className="sx-range" style={box(bodyRange.r1, bodyRange.r2, bodyRange.c1, bodyRange.c2)} />}
          {active.r >= base && <div className="sx-active" style={box(active.r, active.r, active.c, active.c)} />}
          {edit && !(frozen && edit.r === 0) && editorEl}
        </div>
      </div>
      <div className="sr-only" role="status" aria-live="polite">{cellName(sel.fr, sel.fc)} {displayText(ev.value(sel.fr, sel.fc))}</div>
    </div>
  );
}
