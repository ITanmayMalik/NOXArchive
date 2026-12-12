// Tiny external store with undo/redo. History holds pointers to immutable SheetData snapshots.
import { createEvaluator } from "./formula.js";
const LIMIT = 100;
export function createSheetStore(initial) {
  let data = initial, past = [], future = [], version = 0, evRows = null, ev = null;
  const listeners = new Set(), emit = () => { version++; listeners.forEach((l) => l()); };
  const keepGrowth = (snap) => ({ ...snap, nRows: Math.max(snap.nRows, data.nRows), nCols: Math.max(snap.nCols, data.nCols) });
  return {
    get: () => data,
    version: () => version,
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
    /** Records an undoable change. */
    set(next) { if (next === data) return; past.push(data); if (past.length > LIMIT) past.shift(); future = []; data = next; emit(); },
    /** Applies a change that is not recorded (growing the grid, live column resize). */
    quiet(next) { if (next !== data) { data = next; emit(); } },
    /** Pushes `before` as an undo step for changes already applied with quiet(). */
    checkpoint(before) { if (before !== data) { past.push(before); if (past.length > LIMIT) past.shift(); future = []; emit(); } },
    undo() { if (!past.length) return false; future.push(data); data = keepGrowth(past.pop()); emit(); return true; },
    redo() { if (!future.length) return false; past.push(data); data = keepGrowth(future.pop()); emit(); return true; },
    /** Formula evaluator for the current rows, shared by the grid and the status bar. */
    evaluator() { if (evRows !== data.rows) { evRows = data.rows; ev = createEvaluator(data.rows); } return ev; },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
  };
}
