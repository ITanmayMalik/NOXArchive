import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { colName, cellName, displayText, isError, MAX_ROWS, MAX_TEXT } from "../../pages/sheets/formula.js";
import { setCells, clearRange, setFormat, fillRange, rangeOf, rawAt, colWidth, rangeToTsv, pasteText, keyOf, usedBounds, GROW_STEP, MIN_COL_WIDTH, MAX_COL_WIDTH } from "../../pages/sheets/model.js";
import FormulaInput from "./FormulaInput.jsx";
import FilterMenu from "./FilterMenu.jsx";
import { hiddenRows, rowOrder } from "../../pages/sheets/filter.js";

export const ROW_H = 24, HEAD_H = 26, GUTTER = 52, OVER_R = 8, OVER_C = 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** One painted cell. Primitive props only, so React.memo skips every cell whose text and style did not change. */
const Cell = memo(function Cell({ top, left, width, text, a, cls }) {
  return <div className={cls} data-a={a} style={{ top, left, width }} title={text.length > 14 ? text : undefined}>{text}</div>;
});
const cellClass = (f, v) => `sx-cell${typeof v === "number" ? " is-num" : ""}${isError(v) ? " is-err" : ""}${f?.b ? " is-b" : ""}${f?.i ? " is-i" : ""}${f?.u ? " is-u" : ""}${f?.s ? " is-s" : ""}${f?.bd ? " is-bd" : ""}${f?.fg ? ` fg-${f.fg}` : ""}${f?.bg ? ` bg-${f.bg}` : ""}`;

/** Cell editor. */
function Editor({ edit, left, top, width, onDone, pointRef, onText }) {
  const el = useRef(null), done = useRef(false);
  const finish = (move) => { if (done.current) return; done.current = true; onDone(el.current.value, move); };
  return <FormulaInput inputRef={el} initial={edit.initial} pointRef={pointRef} onText={onText} className="sx-editor" aria-label={`Edit ${cellName(edit.r, edit.c)}`} maxLength={MAX_TEXT} style={{ left, top, minWidth: width, height: ROW_H }}
    onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); finish({ dr: e.shiftKey ? -1 : 1, dc: 0 }); }
      else if (e.key === "Tab") { e.preventDefault(); finish({ dr: 0, dc: e.shiftKey ? -1 : 1 }); }
      else if (e.key === "Escape") { e.preventDefault(); done.current = true; onDone(null, { dr: 0, dc: 0 }); }
    }}
    onBlur={() => finish({ dr: 0, dc: 0, keepSel: true })} />;
}

/** Virtualised, keyboard-driven grid. Only visible, non-empty cells exist in the DOM. */
export default function SheetGrid({ store, sel, setSel, apiRef, pointRef, onDraft, onFind, onFilter, children }) {
  const [menu, setMenu] = useState(null);
  const [fillTo, setFillTo] = useState(null);
  const data = useSyncExternalStore(store.subscribe, store.get);
  const ev = store.evaluator();
  const { nRows, nCols, frozen, fmt } = data, base = frozen ? 1 : 0;
  const colX = useMemo(() => { const x = new Float64Array(nCols + 1); for (let c = 0; c < nCols; c++) x[c + 1] = x[c] + colWidth(data, c); return x; }, [nCols, data.widths]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = useMemo(() => hiddenRows(data, store.evaluator()), [data.rows, data.filter, data.fmt]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = useMemo(() => rowOrder(nRows, hidden), [nRows, hidden]);
  const totalW = colX[nCols], bodyH = (order.count - base) * ROW_H;
  const topOf = (r) => (order.index(r) - base) * ROW_H;
  const root = useRef(null), scroller = useRef(null), hdrIn = useRef(null), gutIn = useRef(null), frozIn = useRef(null);
  const [view, setView] = useState({ r0: 0, r1: 40, c0: 0, c1: 14 });
  const [edit, setEdit] = useState(null);
  const latest = useRef(); latest.current = { colX, nRows, nCols, base, sel, data, edit, order, hidden };

  const findCol = (x) => { let lo = 0, hi = nCols - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (colX[mid] <= x) lo = mid; else hi = mid - 1; } return lo; };
  function updateView() {
    const el = scroller.current; if (!el) return;
    const st = el.scrollTop, sl = el.scrollLeft, h = el.clientHeight || 600, w = el.clientWidth || 1000;
    const next = { r0: Math.max(base, base + Math.floor(st / ROW_H) - OVER_R), r1: Math.min(order.count - 1, base + Math.ceil((st + h) / ROW_H) + OVER_R), c0: Math.max(0, findCol(sl) - OVER_C), c1: Math.min(nCols - 1, findCol(sl + w) + OVER_C) };
    setView((v) => (v.r0 === next.r0 && v.r1 === next.r1 && v.c0 === next.c0 && v.c1 === next.c1 ? v : next));
    if (st > 0 && next.r1 >= order.count - 3 && nRows < MAX_ROWS) store.quiet({ ...store.get(), nRows: Math.min(MAX_ROWS, nRows + GROW_STEP) });
  }
  const onScroll = () => {
    const el = scroller.current;
    if (hdrIn.current) hdrIn.current.style.transform = `translateX(${-el.scrollLeft}px)`;
    if (frozIn.current) frozIn.current.style.transform = `translateX(${-el.scrollLeft}px)`;
    if (gutIn.current) gutIn.current.style.transform = `translateY(${-el.scrollTop}px)`;
    updateView();
  };
  useLayoutEffect(updateView, [colX, nRows, base, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewFn = useRef(updateView); viewFn.current = updateView;
  useEffect(() => { const ro = new ResizeObserver(() => viewFn.current()); ro.observe(scroller.current); return () => ro.disconnect(); }, []);

  const ensureVisible = useCallback((r, c) => {
    const el = scroller.current, { colX: cx, base: b, order: o } = latest.current; if (!el) return;
    if (r >= b) { const top = (o.index(r) - b) * ROW_H; if (top < el.scrollTop) el.scrollTop = top; else if (top + ROW_H > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW_H - el.clientHeight; }
    if (cx[c] < el.scrollLeft) el.scrollLeft = cx[c]; else if (cx[c + 1] > el.scrollLeft + el.clientWidth) el.scrollLeft = cx[c + 1] - el.clientWidth;
  }, []);
  const select = useCallback((s) => { setSel(s); ensureVisible(s.fr, s.fc); }, [setSel, ensureVisible]);
  const startEdit = useCallback((r, c, initial) => { setEdit({ r, c, initial: initial ?? rawAt(latest.current.data, r, c) }); ensureVisible(r, c); }, [ensureVisible]);
  useImperativeHandle(apiRef, () => ({ focus: () => root.current?.focus(), startEdit: () => startEdit(latest.current.sel.ar, latest.current.sel.ac), ensureVisible,
    viewport: () => { const el = scroller.current; return { left: el.scrollLeft, top: el.scrollTop, width: el.clientWidth, height: el.clientHeight, colX: latest.current.colX, rowTop: (r) => (latest.current.order.index(r) - latest.current.base) * ROW_H }; } }), [startEdit, ensureVisible]);

  const commitEdit = (value, move) => {
    const { r, c } = edit; setEdit(null); onDraft?.(null);
    if (value !== null) store.set(setCells(store.get(), [{ r, c, v: value }]));
    if (!move.keepSel) { const nr = latest.current.order.step(r, move.dr), nc = clamp(c + move.dc, 0, latest.current.nCols - 1); select({ ar: nr, ac: nc, fr: nr, fc: nc }); root.current?.focus(); }
  };

  // ----- pointer -----
  const cellAt = (e) => {
    const el = scroller.current, rect = el.getBoundingClientRect(), { colX: cx, base: b, order: o } = latest.current;
    const x = clamp(e.clientX - rect.left + el.scrollLeft, 0, cx[cx.length - 1] - 1), y = e.clientY - rect.top + el.scrollTop;
    return { r: o.at(Math.max(b, b + Math.floor(y / ROW_H))), c: findCol(x) };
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
    if (e.button !== 0 || e.target.closest(".sx-editor,.sx-filter-btn")) return;
    const { nRows: n, nCols: nc, sel: s, colX: cx } = latest.current;
    const resize = e.target.closest("[data-resize]");
    if (resize) {
      e.preventDefault(); const c = Number(resize.dataset.resize), before = store.get(), startX = e.clientX, startW = colWidth(before, c);
      const move = (ev2) => store.quiet({ ...before, widths: { ...before.widths, [c]: clamp(Math.round(startW + ev2.clientX - startX), MIN_COL_WIDTH, MAX_COL_WIDTH) } });
      const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); store.checkpoint(before); };
      window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); return;
    }
    // While a formula is waiting for an address, clicking or dragging cells writes it instead of moving the selection.
    const target = pointRef?.current, pointing = e.target.closest(".sx-scroller, .sx-frozen");
    if (pointing && target?.canPoint()) {
      e.preventDefault();
      const rect = pointing.getBoundingClientRect(), frozenRow = pointing.classList.contains("sx-frozen");
      const start = frozenRow ? { r: 0, c: findCol(clamp(e.clientX - rect.left + scroller.current.scrollLeft, 0, cx[cx.length - 1] - 1)) } : cellAt(e);
      let shown = cellName(start.r, start.c);
      target.point(shown);
      dragSelect(0, (ev2) => {
        const to = cellAt(ev2), a = cellName(Math.min(start.r, to.r), Math.min(start.c, to.c)), b = cellName(Math.max(start.r, to.r), Math.max(start.c, to.c)), next = a === b ? a : `${a}:${b}`;
        if (next !== shown) { shown = next; target.point(next, true); }
      });
      return;
    }
    if (e.target.closest(".sx-fill")) {
      e.preventDefault();
      const from = rangeOf(s); let goal = null;
      const move = (ev2) => {
        const to = cellAt(ev2), down = to.r - from.r2, right = to.c - from.c2;
        goal = down <= 0 && right <= 0 ? null : down >= right ? { ...from, r2: to.r } : { ...from, c2: to.c };
        setFillTo(goal);
      };
      const up = () => {
        window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); setFillTo(null);
        if (goal) { store.set(fillRange(store.get(), from, goal, latest.current.hidden)); setSel({ ar: goal.r1, ac: goal.c1, fr: goal.r2, fc: goal.c2 }); }
      };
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
  const onDoubleClick = (e) => { if (e.target.closest(".sx-resize,.sx-ch,.sx-rh,.sx-corner,.sx-editor,.sx-filter-btn")) return; const s = latest.current.sel; startEdit(s.ar, s.ac); };

  // ----- keyboard & clipboard -----
  const onKeyDown = (e) => {
    if (edit) return;
    const { nRows: n, nCols: nc, sel: s, data: d, order: o, hidden: off } = latest.current, mod = e.ctrlKey || e.metaKey;
    const go = (dr, dc) => {
      e.preventDefault();
      const fr = o.step(s.fr, dr), fc = clamp(s.fc + dc, 0, nc - 1);
      select(e.shiftKey ? { ...s, fr, fc } : { ar: fr, ac: fc, fr, fc });
    };
    const page = Math.max(1, Math.floor((scroller.current?.clientHeight || 400) / ROW_H) - 1);
    if (mod) {
      const key = e.key.toLowerCase();
      if (key === "z") { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); return; }
      if (key === "y") { e.preventDefault(); store.redo(); return; }
      if (key === "b") { e.preventDefault(); store.set(setFormat(d, rangeOf(s), { b: true }, off)); return; }
      if (key === "i") { e.preventDefault(); store.set(setFormat(d, rangeOf(s), { i: true }, off)); return; }
      if (key === "u") { e.preventDefault(); store.set(setFormat(d, rangeOf(s), { u: true }, off)); return; }
      if (key === "f") { e.preventDefault(); onFind?.(); return; }
      if (key === "l" && e.shiftKey) { e.preventDefault(); onFilter?.(); return; }
      if (key === "d" || key === "r") { // fill down or right from the first row or column of the selection
        e.preventDefault(); const g = rangeOf(s), down = key === "d";
        if (down ? g.r2 > g.r1 : g.c2 > g.c1) store.set(fillRange(d, down ? { ...g, r2: g.r1 } : { ...g, c2: g.c1 }, g, off));
        return;
      }
      if (key === "a") { e.preventDefault(); const { rMax, cMax } = usedBounds(d); select({ ar: 0, ac: 0, fr: Math.max(rMax, 0), fc: Math.max(cMax, 0) }); return; }
      if (e.key === "Home") { e.preventDefault(); select({ ar: 0, ac: 0, fr: 0, fc: 0 }); return; }
      if (e.key === "End") { e.preventDefault(); const { rMax, cMax } = usedBounds(d); select({ ar: Math.max(rMax, 0), ac: Math.max(cMax, 0), fr: Math.max(rMax, 0), fc: Math.max(cMax, 0) }); return; }
      if (e.key.startsWith("Arrow")) { // jump to the edge of the data region
        e.preventDefault(); const dr = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0, dc = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        let r = s.fr, c = s.fc; const filled = (rr, cc) => rawAt(d, rr, cc) !== "";
        const start = filled(r, c) && filled(dr ? o.step(r, dr) : r, clamp(c + dc, 0, nc - 1));
        for (let k = 0; k < MAX_ROWS * 4; k++) { const nr = dr ? o.step(r, dr) : r, ncc = c + dc; if ((dr && nr === r) || ncc < 0 || ncc >= nc) break; r = nr; c = ncc; if (start ? !filled(dr ? o.step(r, dr) : r, c + dc) : filled(r, c)) break; }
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
      case "Enter": { e.preventDefault(); const r = o.step(s.ar, e.shiftKey ? -1 : 1); select({ ar: r, ac: s.ac, fr: r, fc: s.ac }); return; }
      case "Escape": select({ ar: s.ar, ac: s.ac, fr: s.ar, fc: s.ac }); return;
      case "F2": e.preventDefault(); startEdit(s.ar, s.ac); return;
      case "Delete": case "Backspace": e.preventDefault(); store.set(clearRange(d, rangeOf(s), off)); return;
      default:
        if (e.key.length === 1 && !e.altKey) { e.preventDefault(); startEdit(s.ar, s.ac, e.key); }
    }
  };
  const onCopy = (e) => { if (edit) return; e.preventDefault(); const { data: d, sel: s } = latest.current; e.clipboardData.setData("text/plain", rangeToTsv(d, rangeOf(s), latest.current.hidden)); };
  const onCut = (e) => { if (edit) return; onCopy(e); const { data: d, sel: s } = latest.current; store.set(clearRange(d, rangeOf(s), latest.current.hidden)); };
  const onPaste = (e) => {
    if (edit) return; e.preventDefault();
    const { data: d, sel: s } = latest.current, text = e.clipboardData.getData("text/plain"); if (!text) return;
    const { r1, c1 } = rangeOf(s), res = pasteText(d, r1, c1, text, latest.current.hidden); if (!res) return;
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
      out.push(<Cell key={c} top={top} left={colX[c]} width={colX[c + 1] - colX[c]} text={displayText(v, fm?.n)} a={fm?.a} cls={cellClass(fm, v)} />);
    }
  };
  // Row elements are keyed by row so React reuses DOM while scrolling; cells inside are memoised.
  const rowEls = [], rowHeads = [], colHeads = [], vlines = [];
  for (let i = view.r0; i <= Math.min(view.r1, order.count - 1); i++) {
    if (i < base) continue;
    const r = order.at(i), out = []; paint(r, out, 0);
    rowEls.push(<div key={r} className="sx-row" style={{ top: (i - base) * ROW_H }}>{out}</div>);
  }
  if (frozen) paint(0, strip, 0);
  const range = rangeOf(sel), inRows = (r) => r >= range.r1 && r <= range.r2, inCols = (c) => c >= range.c1 && c <= range.c2;
  for (let i = view.r0; i <= Math.min(view.r1, order.count - 1); i++) if (i >= base) { const r = order.at(i); rowHeads.push(<div key={r} className={`sx-rh${inRows(r) ? " is-active" : ""}${hidden.length && order.index(r - 1) === i && r > 0 ? " after-gap" : ""}`} data-row={r} style={{ top: (i - base) * ROW_H }}>{r + 1}</div>); }
  for (let c = view.c0; c <= Math.min(view.c1, nCols - 1); c++) {
    colHeads.push(<div key={c} className={`sx-ch${inCols(c) ? " is-active" : ""}`} data-col={c} style={{ left: colX[c], width: colX[c + 1] - colX[c] }}>{colName(c)}<i className="sx-resize" data-resize={c} /></div>);
    vlines.push(<i key={c} className="sx-vline" style={{ left: colX[c + 1] - 1 }} />);
  }
  const box = (r1, r2, c1, c2) => ({ left: colX[c1], width: colX[c2 + 1] - colX[c1], top: topOf(r1), height: (order.index(r2 + 1) - order.index(r1)) * ROW_H });
  const filter = data.filter;
  const filterButtons = (top) => filter && Array.from({ length: Math.min(filter.c2, nCols - 1) - filter.c1 + 1 }, (_, i) => filter.c1 + i).map((c) => (
    <button key={c} type="button" className={`sx-filter-btn${filter.hide[c] ? " is-on" : ""}`} aria-label={`Filter column ${colName(c)}`} aria-haspopup="dialog" style={{ left: colX[c + 1] - 21, top: top + 3 }}
      onClick={(e) => setMenu({ col: c, box: e.currentTarget.getBoundingClientRect() })}>▾</button>));
  const bodyRange = range.r2 >= base ? { ...range, r1: Math.max(range.r1, base) } : null;
  const active = { r: sel.ar, c: sel.ac }, activeFrozen = frozen && active.r === 0;
  const editorBox = edit && { left: colX[edit.c], top: topOf(edit.r), width: colX[edit.c + 1] - colX[edit.c] };
  const editorEl = edit && <Editor key={`${edit.r},${edit.c}`} edit={edit} pointRef={pointRef} onText={onDraft} left={editorBox.left} top={frozen && edit.r === 0 ? 0 : editorBox.top} width={editorBox.width} onDone={commitEdit} />;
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
        {filter?.r1 === 0 && filterButtons(0)}
        {edit && edit.r === 0 && editorEl}
      </div></div>}
      <div className="sx-gutter"><div ref={gutIn} className="sx-inner" style={{ height: bodyH }}>{rowHeads}</div></div>
      <div ref={scroller} className="sx-scroller" onScroll={onScroll}>
        <div className="sx-canvas" style={{ width: totalW, height: bodyH }}>
          {vlines}{rowEls}
          {bodyRange && (range.r1 !== range.r2 || range.c1 !== range.c2) && <div className="sx-range" style={box(bodyRange.r1, bodyRange.r2, bodyRange.c1, bodyRange.c2)} />}
          {active.r >= base && !order.isHidden(active.r) && <div className="sx-active" style={box(active.r, active.r, active.c, active.c)} />}
          {fillTo && <div className="sx-fill-preview" style={box(Math.max(fillTo.r1, base), fillTo.r2, fillTo.c1, fillTo.c2)} />}
          {!edit && range.r2 >= base && <div className="sx-fill" title="Drag to fill" style={{ left: colX[range.c2 + 1] - 5, top: (order.index(range.r2 + 1) - base) * ROW_H - 5 }} />}
          {filter && !(frozen && filter.r1 === 0) && filterButtons(topOf(filter.r1))}
          {edit && !(frozen && edit.r === 0) && editorEl}
          {children}
        </div>
      </div>
      {menu && filter && <FilterMenu store={store} col={menu.col} box={menu.box} onClose={() => { setMenu(null); root.current?.focus(); }} />}
      <div className="sr-only" role="status" aria-live="polite">{cellName(sel.fr, sel.fc)} {displayText(ev.value(sel.fr, sel.fc))}</div>
    </div>
  );
}
