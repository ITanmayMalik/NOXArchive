// Tiny external store with undo/redo. History holds pointers to immutable SheetData snapshots.
import { createEvaluator } from "./formula.js";
const LIMIT = 100;
export function createSheetStore(initial) {
  let data = initial, past = [], future = [], version = 0, evKey = [], ev = null, context = null;
  const listeners = new Set(), emit = () => { version++; listeners.forEach((l) => l()); };
  const keepGrowth = (snap) => ({ ...snap, nRows: Math.max(snap.nRows, data.nRows), nCols: Math.max(snap.nCols, data.nCols) });
  return {
    get: () => data,
    version: () => version,
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
    /** Records an undoable change. `effect` {undo, redo} covers what it changed outside this sheet. */
    set(next, effect) { if (next === data) return; past.push({ data, effect }); if (past.length > LIMIT) past.shift(); future = []; data = next; emit(); },
    /** Applies `fn` to the sheet and to all its history, for edits forced by another tab. */
    rewrite(fn) { const next = fn(data); past = past.map((e) => ({ ...e, data: fn(e.data) })); future = future.map((e) => ({ ...e, data: fn(e.data) })); if (next !== data) { data = next; emit(); } },
    /** Shows someone else's changes. `map` applies them to each history entry too, so undo only undoes your own. */
    sync(next, map) {
      past = past.map((e) => ({ ...e, data: map(e.data) })); future = future.map((e) => ({ ...e, data: map(e.data) }));
      if (next !== data) { data = keepGrowth(next); emit(); }
    },
    /** Replaces the sheet with a copy from elsewhere, forgetting the history. */
    reset(next) { past = []; future = []; data = next; emit(); },
    /** Tells the sheet about its workbook: `fn` returns {sheets:[{name,rows}], self}. */
    link(fn) { context = fn; },
    /** Applies a change that is not recorded (growing the grid, live column resize). */
    quiet(next) { if (next !== data) { data = next; emit(); } },
    /** Pushes `before` as an undo step for changes already applied with quiet(). */
    checkpoint(before) { if (before !== data) { past.push({ data: before }); if (past.length > LIMIT) past.shift(); future = []; emit(); } },
    undo() { if (!past.length) return false; const e = past.pop(); future.push({ data, effect: e.effect }); data = keepGrowth(e.data); e.effect?.undo(); emit(); return true; },
    redo() { if (!future.length) return false; const e = future.pop(); past.push({ data, effect: e.effect }); data = keepGrowth(e.data); e.effect?.redo(); emit(); return true; },
    /** Formula evaluator for the current rows, shared by the grid and the status bar. */
    evaluator() {
      const book = context?.(), key = [data.rows, ...(book?.sheets.flatMap((s) => [s.name, s.rows, s.names]) ?? [])];
      if (key.length !== evKey.length || key.some((v, i) => v !== evKey[i])) { evKey = key; ev = createEvaluator(data.rows, book); }
      return ev;
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
