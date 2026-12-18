import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { parseRef, colName, cellName, displayText, isError, MAX_ROWS, SHEET_ROWS, MAX_COLS, MAX_TEXT } from "../../pages/sheets/formula.js";
import { picked, DEFAULT_COLS, setCells, clearRange, setFormat, fillRange, rangeOf, rawAt, colWidth, rangeToTsv, pasteText, keyOf, usedBounds, GROW_STEP, MIN_COL_WIDTH, MAX_COL_WIDTH, borderShadow, fontStack } from "../../pages/sheets/model.js";
import { ruleStyler, wrappedHeights, overlaps, inRect } from "../../pages/sheets/rules.js";
import FormulaInput from "./FormulaInput.jsx";
import FilterMenu from "./FilterMenu.jsx";
import { fitWidth } from "../../pages/sheets/fit.js";
import { hiddenRows, rowOrder } from "../../pages/sheets/filter.js";

export const ROW_H = 24, HEAD_H = 26, GUTTER = 52, OVER_R = 8, OVER_C = 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
/** Index of the slot holding position v, given each slot's start in `starts` (one longer than the number of slots). */
const slotAt = (starts, v) => { let lo = 0, hi = starts.length - 2; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= v) lo = mid; else hi = mid - 1; } return Math.max(0, lo); };
const span = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const isTrue = (v) => String(v).toUpperCase() === "TRUE";

/** Rows holding large text grow to fit it. */
function bigTextHeights(heights, fmt) {
  const out = new Map(heights);
  for (const [key, f] of Object.entries(fmt)) if (f.fs) { const row = Number(key.split(",")[0]), need = Math.ceil((f.fs * 4 * 1.35) / 3); if (need > (out.get(row) ?? ROW_H)) out.set(row, need); }
  return out;
}

/** One painted cell. Primitive props only, so React.memo skips every cell whose text and style did not change. */
const Cell = memo(function Cell({ top, left, width, height, text, a, cls, fill, ink, note, check, edges, family, size }) {
  const style = { top, left, width };
  if (height !== ROW_H) { style.height = height; style.lineHeight = cls.includes(" is-w") ? "17px" : `${height - 1}px`; }
  if (fill) style.background = fill;
  if (ink) style.color = ink;
  if (family) style.fontFamily = family;
  if (size) style.fontSize = `${(size * 4) / 3}px`;
  return <div className={cls} data-a={a} style={edges ? { ...style, boxShadow: edges } : style} title={note || (text.length > 14 ? text : undefined)}>
    {check === undefined ? text : <span className={`sx-box${check ? " is-on" : ""}`} role="checkbox" aria-checked={check} data-check>{check ? "✓" : ""}</span>}</div>;
});

/** Cell editor. */
/** Colours for the cells a formula points at, one per reference so each can be told apart. */
const REF_COLORS = ["#3b82f6", "#22a06b", "#a855f7", "#e5a50a", "#ec4899", "#14a3b8", "#ef6b4a", "#6366f1"];
const REF_SCAN = /"(?:[^"]|"")*"|(?<![A-Za-z0-9_.!'])(\$?[A-Za-z]{1,3}\$?\d{1,6})(?::(\$?[A-Za-z]{1,3}\$?\d{1,6}))?(?![A-Za-z0-9_(!])/g;
/** The cells or ranges named in a formula being typed, each with its own colour (a range is one colour). */
function formulaRefs(text) {
  if (typeof text !== "string" || text[0] !== "=") return [];
  const out = [];
  for (const m of text.matchAll(REF_SCAN)) {
    if (m[0][0] === '"') continue;
    const a = parseRef(m[1]), b = m[2] ? parseRef(m[2]) : a;
    if (!a || !b) continue;
    out.push({ r1: Math.min(a.r, b.r), r2: Math.max(a.r, b.r), c1: Math.min(a.c, b.c), c2: Math.max(a.c, b.c), color: REF_COLORS[out.length % REF_COLORS.length] });
  }
  return out;
}
function Editor({ edit, left, top, width, height, onDone, pointRef, onText }) {
  const el = useRef(null), done = useRef(false);
  const finish = (move) => { if (done.current) return; done.current = true; onDone(el.current.value, move); };
  return <FormulaInput inputRef={el} initial={edit.initial} pointRef={pointRef} onText={onText} className="sx-editor" aria-label={`Edit ${cellName(edit.r, edit.c)}`} maxLength={MAX_TEXT} style={{ left, top, minWidth: width, height }}
    onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); finish({ dr: e.shiftKey ? -1 : 1, dc: 0 }); }
      else if (e.key === "Tab") { e.preventDefault(); finish({ dr: 0, dc: e.shiftKey ? -1 : 1 }); }
      else if (e.key === "Escape") { e.preventDefault(); done.current = true; onDone(null, { dr: 0, dc: 0 }); }
    }}
    onBlur={() => finish({ dr: 0, dc: 0, keepSel: true })} />;
}

/** The choices of a dropdown cell. */
function Choices({ options, box, value, onPick, onClose }) {
  const el = useRef(null);
  useEffect(() => {
    const away = (e) => { if (!el.current.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", away, true); el.current.querySelector("button")?.focus();
    return () => document.removeEventListener("mousedown", away, true);
  }, [onClose]);
  return createPortal(<div ref={el} className="sx-filter-menu sx-choices" role="listbox" aria-label="Choose a value" style={{ left: clamp(box.left, 8, window.innerWidth - 256), top: clamp(box.bottom + 2, 8, window.innerHeight - 320), minWidth: box.width }}
    onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const all = [...el.current.querySelectorAll("button")], at = all.indexOf(document.activeElement); all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus(); }
    }}>
    {options.map((o) => <button key={o} type="button" role="option" aria-selected={o === value} onClick={() => onPick(o)}>{o}</button>)}
    {value && <button type="button" onClick={() => onPick("")}>Clear</button>}
  </div>, document.body);
}

/**
 * Virtualised, keyboard-driven grid. Only visible, non-empty cells exist in the DOM. Frozen rows and columns are separate
 * panes that share one set of coordinates with the scrolling area, so a box or a merged cell lines up across all four.
 */
export default function SheetGrid({ store, sel, setSel, apiRef, pointRef, pointPrefix = "", onDraft, onFind, onFilter, onMenu, children }) {
  const [menu, setMenu] = useState(null), [choices, setChoices] = useState(null);
  const [fillTo, setFillTo] = useState(null);
  const data = useSyncExternalStore(store.subscribe, store.get);
  const ev = store.evaluator();
  const { nRows, nCols, fmt } = data, fRows = Math.min(data.frozenRows ?? 0, nRows), fCols = Math.min(data.frozenCols ?? 0, nCols);
  const merges = data.merges ?? [];
  const colX = useMemo(() => { const x = new Float64Array(nCols + 1); for (let c = 0; c < nCols; c++) x[c + 1] = x[c] + colWidth(data, c); return x; }, [nCols, data.widths, data.hidCols]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = useMemo(() => hiddenRows(data, store.evaluator()), [data.rows, data.filter, data.fmt, data.hidRows]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = useMemo(() => rowOrder(nRows, hidden), [nRows, hidden]);
  const tall = useMemo(() => bigTextHeights(wrappedHeights(data, store.evaluator(), (c) => colWidth(data, c), (v, f) => displayText(v, f.n, f.d)), data.fmt), [data.rows, data.fmt, data.widths]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowY = useMemo(() => { const y = new Float64Array(order.count + 1); for (let i = 0; i < order.count; i++) y[i + 1] = y[i] + (tall.size ? tall.get(order.at(i)) ?? ROW_H : ROW_H); return y; }, [order, tall]);
  const base = order.index(fRows), frozenW = colX[fCols], frozenH = rowY[base];
  const totalW = colX[nCols], totalH = rowY[order.count];
  const root = useRef(null), scroller = useRef(null), at = useRef({ l: 0, t: 0 });
  const colheadIn = useRef(null), gutterIn = useRef(null), topIn = useRef(null), leftIn = useRef(null);
  const [view, setView] = useState({ r0: 0, r1: 40, c0: 0, c1: 14 });
  const [edit, setEdit] = useState(null), [liveText, setLiveText] = useState(null);
  const draftSeen = (t) => { setLiveText(t ?? null); onDraft?.(t); };
  const latest = useRef(); latest.current = { colX, rowY, nRows, nCols, base, fRows, fCols, frozenW, frozenH, sel, data, edit, order, hidden, merges };

  const findCol = (x) => slotAt(latest.current.colX, x);
  const findRow = (y) => latest.current.order.at(slotAt(latest.current.rowY, y));
  const mergeAt = (r, c) => latest.current.merges.find((g) => inRect(g, r, c));
  /** The selection for a single cell, which is the whole block when the cell is merged. */
  const cellSel = (r, c) => { const g = mergeAt(r, c); return g ? { ar: g.r1, ac: g.c1, fr: g.r2, fc: g.c2 } : { ar: r, ac: c, fr: r, fc: c }; };
  /** d columns away, skipping hidden ones. */
  const stepCol = (c, d) => {
    const { colX: x, nCols: n } = latest.current; let out = c;
    for (let left = Math.abs(d), i = c + Math.sign(d); left && i >= 0 && i < n; i += Math.sign(d)) if (x[i + 1] > x[i]) { out = i; left--; }
    return out;
  };

  function updateView() {
    const el = scroller.current; if (!el) return;
    const st = el.scrollTop, sl = el.scrollLeft, h = el.clientHeight || 600, w = el.clientWidth || 1000;
    const next = {
      r0: Math.max(base, slotAt(rowY, st + frozenH) - OVER_R), r1: Math.min(order.count - 1, slotAt(rowY, st + frozenH + h) + OVER_R),
      c0: Math.max(fCols, slotAt(colX, sl + frozenW) - OVER_C), c1: Math.min(nCols - 1, slotAt(colX, sl + frozenW + w) + OVER_C),
    };
    setView((v) => (v.r0 === next.r0 && v.r1 === next.r1 && v.c0 === next.c0 && v.c1 === next.c1 ? v : next));
    // More rows and columns appear as the end is scrolled to.
    const moreRows = st > 0 && next.r1 >= order.count - 3 && nRows < SHEET_ROWS, moreCols = sl > 0 && next.c1 >= nCols - 2 && nCols < MAX_COLS;
    if (moreRows || moreCols) store.quiet({ ...store.get(), nRows: moreRows ? Math.min(SHEET_ROWS, nRows + GROW_STEP) : nRows, nCols: moreCols ? Math.min(MAX_COLS, nCols + DEFAULT_COLS) : nCols });
  }
  const shiftPanes = () => {
    const { l, t } = at.current, { frozenW: w, frozenH: h } = latest.current;
    if (colheadIn.current) colheadIn.current.style.transform = `translateX(${-(w + l)}px)`;
    if (topIn.current) topIn.current.style.transform = `translateX(${-(w + l)}px)`;
    if (gutterIn.current) gutterIn.current.style.transform = `translateY(${-(h + t)}px)`;
    if (leftIn.current) leftIn.current.style.transform = `translateY(${-(h + t)}px)`;
  };
  const onScroll = () => { const el = scroller.current; at.current = { l: el.scrollLeft, t: el.scrollTop }; shiftPanes(); updateView(); };
  useLayoutEffect(shiftPanes);
  useLayoutEffect(updateView, [colX, rowY, base, fCols, order]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewFn = useRef(updateView); viewFn.current = updateView;
  useEffect(() => { const ro = new ResizeObserver(() => viewFn.current()); ro.observe(scroller.current); return () => ro.disconnect(); }, []);

  const ensureVisible = useCallback((r, c) => {
    const el = scroller.current, { colX: cx, rowY: ry, base: b, fCols: fc, frozenW: w, frozenH: h, order: o } = latest.current; if (!el) return;
    const i = r === null ? -1 : o.index(r);
    if (i >= b) { const top = ry[i] - h, bottom = ry[i + 1] - h; if (top < el.scrollTop) el.scrollTop = top; else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight; }
    if (c !== null && c >= fc) { const left = cx[c] - w, right = cx[c + 1] - w; if (left < el.scrollLeft) el.scrollLeft = left; else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth; }
  }, []);
  // Picking a whole column or row leaves the view where it is, rather than jumping to the far end of it.
  const select = useCallback((s) => {
    setSel(s);
    const { nRows: rows, nCols: cols } = latest.current;
    ensureVisible(s.ar === 0 && s.fr >= rows - 1 ? null : s.fr, s.ac === 0 && s.fc >= cols - 1 ? null : s.fc);
  }, [setSel, ensureVisible]);
  const startEdit = useCallback((r, c, initial) => { setEdit({ r, c, initial: initial ?? rawAt(latest.current.data, r, c) }); ensureVisible(r, c); }, [ensureVisible]);
  useImperativeHandle(apiRef, () => ({ focus: () => root.current?.focus(), startEdit: () => startEdit(latest.current.sel.ar, latest.current.sel.ac), ensureVisible,
    viewport: () => { const el = scroller.current, l = latest.current; return { left: el.scrollLeft + l.frozenW, top: el.scrollTop + l.frozenH, width: el.clientWidth, height: el.clientHeight, colX: l.colX, rowTop: (r) => l.rowY[l.order.index(r)] }; } }), [startEdit, ensureVisible]);

  const commitEdit = (value, move) => {
    const { r, c } = edit; setEdit(null); setLiveText(null); onDraft?.(null);
    if (value !== null) store.set(setCells(store.get(), [{ r, c, v: value }]));
    if (!move.keepSel) { const g = mergeAt(r, c), o = latest.current.order; select(cellSel(o.step(g && move.dr > 0 ? g.r2 : r, move.dr), stepCol(g && move.dc > 0 ? g.c2 : c, move.dc))); root.current?.focus(); }
  };
  /** Ticks or unticks the checkbox cells of a range, all to the opposite of the first one. */
  const toggleChecks = (range, first) => {
    const d = store.get(), on = !isTrue(rawAt(d, first.r, first.c)), edits = [];
    for (let r = range.r1; r <= range.r2; r++) for (let c = range.c1; c <= range.c2; c++) if (d.fmt[keyOf(r, c)]?.ck) edits.push({ r, c, v: on ? "TRUE" : "FALSE" });
    store.set(setCells(d, edits));
  };

  // ----- pointer -----
  /** The cell under the pointer, whichever pane it is over. */
  const cellAt = (e) => {
    const el = scroller.current, rect = el.getBoundingClientRect(), { colX: cx, rowY: ry, frozenW: w, frozenH: h } = latest.current;
    const x = w && e.clientX < rect.left ? e.clientX - rect.left + w : e.clientX - rect.left + el.scrollLeft + w;
    const y = h && e.clientY < rect.top ? e.clientY - rect.top + h : e.clientY - rect.top + el.scrollTop + h;
    return { r: findRow(clamp(y, 0, ry[ry.length - 1] - 1)), c: findCol(clamp(x, 0, cx[cx.length - 1] - 1)) };
  };
  const dragSelect = (onMove) => {
    const move = (e) => {
      const el = scroller.current, rect = el.getBoundingClientRect();
      if (e.clientY > rect.bottom) el.scrollTop += 24; else if (e.clientY < rect.top) el.scrollTop -= 24;
      if (e.clientX > rect.right) el.scrollLeft += 40; else if (e.clientX < rect.left) el.scrollLeft -= 40;
      onMove(e);
    };
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  };
  const onMouseDown = (e) => {
    if (e.button !== 0 || e.target.closest(".sx-editor,.sx-filter-btn,.sx-drop")) return;
    const { nRows: n, nCols: nc, sel: s } = latest.current;
    const resize = e.target.closest("[data-resize]");
    if (resize) {
      e.preventDefault(); const c = Number(resize.dataset.resize), before = store.get(), startX = e.clientX, startW = colWidth(before, c);
      const move = (ev2) => store.quiet({ ...before, widths: { ...before.widths, [c]: clamp(Math.round(startW + ev2.clientX - startX), MIN_COL_WIDTH, MAX_COL_WIDTH) } });
      const up = (ev2) => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); if (ev2.clientX !== startX) store.checkpoint(before); };
      window.addEventListener("mousemove", move); window.addEventListener("mouseup", up); return;
    }
    const pane = e.target.closest("[data-pane]");
    // While a formula is waiting for an address, clicking or dragging cells writes it instead of moving the selection.
    const target = pointRef?.current;
    if (pane && target?.canPoint()) {
      e.preventDefault();
      const start = cellAt(e);
      let shown = cellName(start.r, start.c);
      target.point(pointPrefix + shown);
      dragSelect((ev2) => {
        const to = cellAt(ev2), a = cellName(Math.min(start.r, to.r), Math.min(start.c, to.c)), b = cellName(Math.max(start.r, to.r), Math.max(start.c, to.c)), next = a === b ? a : `${a}:${b}`;
        if (next !== shown) { shown = next; target.point(pointPrefix + next, true); }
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
      dragSelect((ev2) => setSel((p) => ({ ...p, fc: cellAt(ev2).c, fr: n - 1 }))); return;
    }
    if (rowHead) {
      e.preventDefault(); const r = Number(rowHead.dataset.row); select(e.shiftKey ? { ...s, fr: r, fc: nc - 1 } : { ar: r, ac: 0, fr: r, fc: nc - 1 }); root.current.focus();
      dragSelect((ev2) => setSel((p) => ({ ...p, fr: cellAt(ev2).r, fc: nc - 1 }))); return;
    }
    if (!pane) return;
    if (pane === scroller.current && (e.clientX - pane.getBoundingClientRect().left > pane.clientWidth || e.clientY - pane.getBoundingClientRect().top > pane.clientHeight)) return; // scrollbar
    const hit = cellAt(e);
    e.preventDefault(); root.current.focus();
    select(e.shiftKey ? { ...s, fr: hit.r, fc: hit.c } : cellSel(hit.r, hit.c));
    if (e.target.closest("[data-check]")) { toggleChecks({ r1: hit.r, c1: hit.c, r2: hit.r, c2: hit.c }, hit); return; }
    dragSelect((ev2) => { const h2 = cellAt(ev2); setSel((p) => (p.fr === h2.r && p.fc === h2.c ? p : { ...p, fr: h2.r, fc: h2.c })); });
  };
  /** Double-clicking a column's border makes it as wide as its longest text; with several columns picked, each of them. */
  const fitColumns = (col) => {
    const d = store.get(), r = rangeOf(latest.current.sel);
    const wholeColumns = r.r1 === 0 && r.r2 >= latest.current.nRows - 1 && col >= r.c1 && col <= r.c2;
    const context = document.createElement("canvas").getContext("2d"), font = getComputedStyle(root.current);
    const measure = (text, f) => { context.font = `${f?.i ? "italic " : ""}${f?.b ? "700" : font.fontWeight} ${f?.fs ? `${(f.fs * 4) / 3}px` : font.fontSize} ${fontStack(f?.ff) ?? font.fontFamily}`; return context.measureText(text).width; };
    const evaluator = store.evaluator(), textOf = (row, c, f) => (d.rows[row]?.[c] || evaluator.spilled(row, c) ? displayText(evaluator.value(row, c), f?.n, f?.d) : "");
    const widths = { ...d.widths };
    for (let c = wholeColumns ? r.c1 : col; c <= (wholeColumns ? r.c2 : col); c++) { const w = fitWidth(d, c, textOf, measure); if (w) widths[c] = w; }
    store.set({ ...d, widths });
  };
  const onContextMenu = (e) => {
    if (edit || e.target.closest(".sx-editor,.sx-filter-btn,.sx-drop,.sx-chart")) return;
    const head = e.target.closest("[data-col]"), row = e.target.closest("[data-row]"), pane = e.target.closest("[data-pane]");
    const { nRows: n, nCols: nc, sel: s } = latest.current, r = rangeOf(s);
    if (head) {
      const c = Number(head.dataset.col);
      if (!(c >= r.c1 && c <= r.c2 && r.r1 === 0 && r.r2 >= n - 1)) select({ ar: 0, ac: c, fr: n - 1, fc: c });
    } else if (row) {
      const i = Number(row.dataset.row);
      if (!(i >= r.r1 && i <= r.r2 && r.c1 === 0 && r.c2 >= nc - 1)) select({ ar: i, ac: 0, fr: i, fc: nc - 1 });
    } else if (pane && e.clientX) {
      const hit = cellAt(e);
      if (!(hit.r >= r.r1 && hit.r <= r.r2 && hit.c >= r.c1 && hit.c <= r.c2)) select(cellSel(hit.r, hit.c));
    }
    e.preventDefault(); root.current.focus();
    const box = root.current.querySelector(".sx-active")?.getBoundingClientRect(); // opened from the keyboard: at the cell
    onMenu?.({ x: e.clientX || box?.left || 80, y: e.clientY || box?.bottom || 80, kind: head ? "column" : row ? "row" : "cell" });
  };
  const onDoubleClick = (e) => { const edge = e.target.closest("[data-resize]"); if (edge) { fitColumns(Number(edge.dataset.resize)); return; } if (e.target.closest(".sx-resize,.sx-ch,.sx-rh,.sx-corner,.sx-editor,.sx-filter-btn,.sx-drop,[data-check]")) return; const s = latest.current.sel; startEdit(s.ar, s.ac); };

  // ----- keyboard & clipboard -----
  const onKeyDown = (e) => {
    if (edit) return;
    const { nCols: nc, sel: s, data: d, order: o, hidden: off } = latest.current, mod = e.ctrlKey || e.metaKey;
    const go = (dr, dc) => {
      e.preventDefault();
      if (e.shiftKey) { select({ ...s, fr: o.step(s.fr, dr), fc: stepCol(s.fc, dc) }); return; }
      const g = mergeAt(s.ar, s.ac);
      select(cellSel(o.step(g && dr > 0 ? g.r2 : s.ar, dr), stepCol(g && dc > 0 ? g.c2 : s.ac, dc)));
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
    if (e.altKey && e.key === "ArrowDown" && d.fmt[keyOf(s.ar, s.ac)]?.dv) { e.preventDefault(); root.current.querySelector(".sx-drop")?.click(); return; }
    if (e.key === " " && d.fmt[keyOf(s.ar, s.ac)]?.ck) { e.preventDefault(); toggleChecks(rangeOf(s), { r: s.ar, c: s.ac }); return; }
    switch (e.key) {
      case "ArrowDown": return go(1, 0);
      case "ArrowUp": return go(-1, 0);
      case "ArrowRight": return go(0, 1);
      case "ArrowLeft": return go(0, -1);
      case "PageDown": return go(page, 0);
      case "PageUp": return go(-page, 0);
      case "Home": return go(0, -s.fc);
      case "End": return go(0, nc - 1 - s.fc);
      case "Tab": { e.preventDefault(); const g = mergeAt(s.ar, s.ac); select(cellSel(s.ar, stepCol(g && !e.shiftKey ? g.c2 : s.ac, e.shiftKey ? -1 : 1))); return; }
      case "Enter": { e.preventDefault(); const g = mergeAt(s.ar, s.ac); select(cellSel(o.step(g && !e.shiftKey ? g.r2 : s.ar, e.shiftKey ? -1 : 1), s.ac)); return; }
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
  const styleOf = ruleStyler(data, ev);
  const box = (r1, r2, c1, c2) => { const i = order.index(r1), j = order.index(r2 + 1); return { left: colX[c1], width: colX[c2 + 1] - colX[c1], top: rowY[i], height: rowY[j] - rowY[i] }; };
  const paintCell = (r, c, place) => {
    const raw = data.rows[r]?.[c], f = fmt[keyOf(r, c)], spilled = !raw && ev.spilled(r, c);
    const v = raw || spilled ? ev.value(r, c) : null, rule = styleOf(r, c, v);
    if (!raw && !f && !spilled && !rule) return null;
    const text = displayText(v, f?.n, f?.d), invalid = f?.dv && raw && !raw.startsWith("=") && !f.dv.includes(raw);
    const cls = `sx-cell${typeof v === "number" ? " is-num" : ""}${isError(v) ? " is-err" : ""}${f?.b ? " is-b" : ""}${f?.i ? " is-i" : ""}${f?.u ? " is-u" : ""}${f?.s ? " is-s" : ""}${f?.w ? " is-w" : ""}${f?.note ? " has-note" : ""}${invalid ? " is-invalid" : ""}${f?.fg ? ` fg-${f.fg}` : ""}${rule?.cls ? ` ${rule.cls}` : f?.bg ? ` bg-${f.bg}` : ""}${place.merged ? " is-merged" : ""}`;
    return <Cell key={`${r},${c}`} top={place.top} left={place.left} width={place.width} height={place.height} text={text} a={f?.a} cls={cls} fill={rule?.style ?? (rule?.cls ? undefined : picked(f).fill)} ink={picked(f).ink} note={f?.note} check={f?.ck ? isTrue(v) : undefined} edges={borderShadow(f)} family={fontStack(f?.ff)} size={f?.fs} />;
  };
  /** The cells of one pane: visible row positions `is` and columns `cs`. */
  const paint = (is, cs) => {
    const out = [];
    if (!is.length || !cs.length) return out;
    const seen = { r1: order.at(is[0]), r2: order.at(is[is.length - 1]), c1: cs[0], c2: cs[cs.length - 1] };
    const here = merges.filter((g) => overlaps(g, seen));
    for (const i of is) {
      const r = order.at(i), top = rowY[i], height = rowY[i + 1] - top;
      for (const c of cs) {
        if (colX[c + 1] === colX[c] || (here.length && here.some((g) => inRect(g, r, c)))) continue;
        const cell = paintCell(r, c, { top, height, left: colX[c], width: colX[c + 1] - colX[c] });
        if (cell) out.push(cell);
      }
    }
    for (const g of here) {
      const place = { ...box(g.r1, g.r2, g.c1, g.c2), merged: true };
      if (place.width && place.height) out.push(paintCell(g.r1, g.c1, place) ?? <div key={`m${g.r1},${g.c1}`} className="sx-cell is-merged" style={{ top: place.top, left: place.left, width: place.width, height: place.height }} />);
    }
    return out;
  };

  const last = Math.min(view.r1, order.count - 1);
  const bodyRows = span(Math.max(view.r0, base), last), frozenRowIds = span(0, base - 1);
  const bodyCols = span(Math.max(view.c0, fCols), Math.min(view.c1, nCols - 1)), frozenColIds = span(0, fCols - 1);
  const range = rangeOf(sel), inRows = (r) => r >= range.r1 && r <= range.r2, inCols = (c) => c >= range.c1 && c <= range.c2;
  const activeMerge = merges.find((g) => inRect(g, sel.ar, sel.ac));
  const activeBox = !order.isHidden(sel.ar) && colX[sel.ac + 1] > colX[sel.ac] && (activeMerge ? box(activeMerge.r1, activeMerge.r2, activeMerge.c1, activeMerge.c2) : box(sel.ar, sel.ar, sel.ac, sel.ac));
  const single = (range.r1 === range.r2 && range.c1 === range.c2) || (activeMerge && range.r1 === activeMerge.r1 && range.r2 === activeMerge.r2 && range.c1 === activeMerge.c1 && range.c2 === activeMerge.c2);
  const filter = data.filter;
  const activeFmt = fmt[keyOf(sel.ar, sel.ac)];
  /** Which pane owns a cell, so the editor and buttons are drawn once. */
  const paneOf = (r, c) => `${r < fRows ? "t" : "b"}${c < fCols ? "l" : "r"}`;
  const refBoxes = edit ? formulaRefs(liveText ?? edit.initial).map((g) => ({ ...g, box: order.isHidden(g.r1) ? null : box(g.r1, g.r2, g.c1, g.c2) })) : [];
  const overlay = (id) => <>
    {!single && <div className="sx-range" style={box(range.r1, range.r2, range.c1, range.c2)} />}
    {edit && refBoxes.map((g, i) => (g.box ? <div key={`ref${i}`} className="sx-ref" style={{ ...g.box, borderColor: g.color, background: `color-mix(in srgb, ${g.color} 16%, transparent)` }} /> : null))}
    {activeBox && <div className="sx-active" style={activeBox} />}
    {fillTo && <div className="sx-fill-preview" style={box(fillTo.r1, fillTo.r2, fillTo.c1, fillTo.c2)} />}
    {!edit && paneOf(range.r2, range.c2) === id && !order.isHidden(range.r2) && <div className="sx-fill" title="Drag to fill" style={{ left: colX[range.c2 + 1] - 5, top: rowY[order.index(range.r2) + 1] - 5 }} />}
    {filter && Array.from({ length: Math.min(filter.c2, nCols - 1) - filter.c1 + 1 }, (_, k) => filter.c1 + k).filter((c) => paneOf(filter.r1, c) === id && colX[c + 1] > colX[c]).map((c) => (
      <button key={c} type="button" className={`sx-filter-btn${filter.hide[c] ? " is-on" : ""}`} aria-label={`Filter column ${colName(c)}`} aria-haspopup="dialog" style={{ left: colX[c + 1] - 21, top: rowY[order.index(filter.r1)] + 3 }}
        onClick={(e) => setMenu({ col: c, box: e.currentTarget.getBoundingClientRect() })}>▾</button>))}
    {!edit && activeFmt?.dv && activeBox && paneOf(sel.ar, sel.ac) === id && <button type="button" className="sx-drop" aria-label="Choose a value" aria-haspopup="listbox" style={{ left: activeBox.left + activeBox.width - 20, top: activeBox.top + 3 }}
      onClick={(e) => setChoices({ r: sel.ar, c: sel.ac, options: activeFmt.dv, box: e.currentTarget.getBoundingClientRect() })}>▾</button>}
    {edit && paneOf(edit.r, edit.c) === id && <Editor key={`${edit.r},${edit.c}`} edit={edit} pointRef={pointRef} onText={draftSeen} left={colX[edit.c]} top={rowY[order.index(edit.r)]} width={colX[edit.c + 1] - colX[edit.c]} height={rowY[order.index(edit.r) + 1] - rowY[order.index(edit.r)]} onDone={commitEdit} />}
  </>;
  const lines = (is, cs) => <>
    {cs.map((c) => <i key={c} className="sx-vline" style={{ left: colX[c + 1] - 1, height: totalH }} />)}
    {is.map((i) => <i key={i} className="sx-hline" style={{ top: rowY[i + 1] - 1, width: totalW }} />)}
  </>;
  const colHeads = (cs) => cs.filter((c) => colX[c + 1] > colX[c]).map((c) => <div key={c} className={`sx-ch${inCols(c) ? " is-active" : ""}${data.hidCols?.includes(c - 1) ? " after-gap" : ""}`} data-col={c} style={{ left: colX[c], width: colX[c + 1] - colX[c] }}>{colName(c)}<i className="sx-resize" data-resize={c} /></div>);
  const rowHeads = (is) => is.map((i) => { const r = order.at(i); return <div key={r} className={`sx-rh${inRows(r) ? " is-active" : ""}${r > 0 && order.isHidden(r - 1) ? " after-gap" : ""}`} data-row={r} style={{ top: rowY[i], height: rowY[i + 1] - rowY[i] }}>{r + 1}</div>; });
  const inner = { width: totalW, height: totalH };
  const gridStyle = { gridTemplateColumns: `${GUTTER}px ${frozenW}px minmax(0,1fr)`, gridTemplateRows: `${HEAD_H}px ${frozenH}px minmax(0,1fr)` };

  return (
    <div ref={root} className="sx-grid" role="grid" aria-label="Spreadsheet" aria-rowcount={nRows} aria-colcount={nCols} aria-multiselectable="true" tabIndex={0} style={gridStyle}
      onMouseDown={onMouseDown} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu} onKeyDown={onKeyDown} onCopy={onCopy} onCut={onCut} onPaste={onPaste}>
      <div className="sx-corner" aria-label="Select all" />
      <div className={`sx-colhead${fCols ? " is-frozen" : ""}`}><div className="sx-inner" style={{ width: frozenW, height: HEAD_H }}>{colHeads(frozenColIds)}</div></div>
      <div className="sx-colhead"><div ref={colheadIn} className="sx-inner" style={{ width: totalW, height: HEAD_H }}>{colHeads(bodyCols)}</div></div>
      <div className={`sx-gutter${fRows ? " is-frozen-rows" : ""}`}><div className="sx-inner" style={{ height: frozenH }}>{rowHeads(frozenRowIds)}</div></div>
      <div className={`sx-pane${fCols ? " is-frozen" : ""}${fRows ? " is-frozen-rows" : ""}`} data-pane="tl"><div className="sx-inner" style={inner}>{lines(frozenRowIds, frozenColIds)}{paint(frozenRowIds, frozenColIds)}{fRows > 0 && fCols > 0 && overlay("tl")}</div></div>
      <div className={`sx-pane${fRows ? " is-frozen-rows" : ""}`} data-pane="tr"><div ref={topIn} className="sx-inner" style={inner}>{lines(frozenRowIds, bodyCols)}{paint(frozenRowIds, bodyCols)}{fRows > 0 && overlay("tr")}</div></div>
      <div className="sx-gutter"><div ref={gutterIn} className="sx-inner" style={{ height: totalH }}>{rowHeads(bodyRows)}</div></div>
      <div className={`sx-pane${fCols ? " is-frozen" : ""}`} data-pane="bl"><div ref={leftIn} className="sx-inner" style={inner}>{lines(bodyRows, frozenColIds)}{paint(bodyRows, frozenColIds)}{fCols > 0 && overlay("bl")}</div></div>
      <div ref={scroller} className="sx-scroller" data-pane="br" onScroll={onScroll}>
        <div className="sx-canvas" style={{ width: totalW - frozenW, height: totalH - frozenH }}>
          <div className="sx-shift" style={{ left: -frozenW, top: -frozenH, width: totalW, height: totalH }}>
            {lines(bodyRows, bodyCols)}{paint(bodyRows, bodyCols)}{overlay("br")}{children}
          </div>
        </div>
      </div>
      {menu && filter && <FilterMenu store={store} col={menu.col} box={menu.box} onClose={() => { setMenu(null); root.current?.focus(); }} />}
      {choices && <Choices options={choices.options} box={choices.box} value={rawAt(data, choices.r, choices.c)} onClose={() => { setChoices(null); root.current?.focus(); }}
        onPick={(v) => { store.set(setCells(store.get(), [{ r: choices.r, c: choices.c, v }])); setChoices(null); root.current?.focus(); }} />}
      <div className="sr-only" role="status" aria-live="polite">{cellName(sel.fr, sel.fc)} {displayText(ev.value(sel.fr, sel.fc))}</div>
    </div>
  );
}
