// Live editing works on changes: each person's edit becomes a short list of steps, the server puts every list in one
// order, and everyone replays them in that order. Nothing here talks to a server.
// A "book" is the list of tabs: [{id, name, data}].
import { insertRows, deleteRows, insertCols, deleteCols, followShifts, followRename, setCells, structuralSince, emptyData, fromNote, toNote } from "../model.js";
import { fromWorkbook, toWorkbook, uniqueName, MAX_TABS } from "../workbook.js";

/** Settings stored beside the cells; each is replaced as a whole, so two people changing different ones both keep theirs. */
const SETTINGS = ["widths", "frozen", "nCols", "charts", "filter", "rules", "merges", "names", "hidRows", "hidCols", "frozenRows", "frozenCols"];
export const PART = 60000, OP_MAX = 60000, TRAIL = 2000;

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** A structural step on one tab, with the references other tabs hold into it. */
function reshape(book, step) {
  const at = book.findIndex((t) => t.id === step.tab); if (at < 0) return book;
  const fn = step.axis === "r" ? (step.n > 0 ? insertRows : deleteRows) : (step.n > 0 ? insertCols : deleteCols);
  const name = book[at].name, next = fn(book[at].data, step.at, Math.abs(step.n));
  if (next === book[at].data) return book;
  const shifts = [[step.axis, step.at, step.n]];
  return book.map((t, i) => ({ ...t, data: followShifts(i === at ? next : t.data, name, shifts) }));
}

export function applyStep(book, step) {
  const change = (fn) => book.map((t) => (t.id === step.tab ? { ...t, data: fn(t.data) } : t));
  switch (step.k) {
    case "shape": return reshape(book, step);
    case "cells": return change((d) => setCells(d, step.c.map(([r, c, v]) => ({ r, c, v }))));
    case "fmt": return change((d) => {
      const fmt = { ...d.fmt };
      for (const [key, value] of step.f) if (value) fmt[key] = value; else delete fmt[key];
      return { ...d, fmt };
    });
    case "set": return SETTINGS.includes(step.key) ? change((d) => ({ ...d, [step.key]: step.value })) : book;
    case "tab+": {
      if (book.length >= MAX_TABS || book.some((t) => t.id === step.id)) return book;
      const next = book.slice();
      next.splice(Math.min(step.at, next.length), 0, { id: step.id, name: uniqueName(book, step.name), data: fromNote(step.note) });
      return next;
    }
    case "tab-": return book.length > 1 ? book.filter((t) => t.id !== step.id) : book;
    case "name": return book.map((t) => (t.id === step.id ? { ...t, name: uniqueName(book, step.name, step.id) } : t));
    case "order": {
      const place = new Map(step.ids.map((id, i) => [id, i]));
      return book.slice().sort((a, b) => (place.get(a.id) ?? 99) - (place.get(b.id) ?? 99));
    }
    default: return book;
  }
}
export const applySteps = (book, steps) => steps.reduce(applyStep, book);

function diffTab(id, before, after) {
  const cells = [], fmt = [], steps = [];
  if (before.rows !== after.rows) {
    for (let r = 0, n = Math.max(before.rows.length, after.rows.length); r < n; r++) {
      const a = before.rows[r], b = after.rows[r];
      if (a === b) continue;
      for (let c = 0, m = Math.max(a?.length ?? 0, b?.length ?? 0); c < m; c++) if ((a?.[c] ?? "") !== (b?.[c] ?? "")) cells.push([r, c, b?.[c] ?? ""]);
    }
  }
  if (before.fmt !== after.fmt) {
    for (const key of new Set([...Object.keys(before.fmt), ...Object.keys(after.fmt)])) if (!same(before.fmt[key], after.fmt[key])) fmt.push([key, after.fmt[key] ?? null]);
  }
  // Big pastes are cut into pieces so no single change is too large to store.
  for (let i = 0; i < cells.length; i += 500) steps.push({ k: "cells", tab: id, c: cells.slice(i, i + 500) });
  for (let i = 0; i < fmt.length; i += 500) steps.push({ k: "fmt", tab: id, f: fmt.slice(i, i + 500) });
  for (const key of SETTINGS) if (!same(before[key], after[key])) steps.push({ k: "set", tab: id, key, value: after[key] ?? null });
  return steps;
}

/** The steps that turn `before` into `after`. */
export function diffBooks(before, after) {
  const steps = [];
  let base = before;
  // Inserting and deleting rows or columns travels as itself, so it can be replayed on top of other people's edits.
  for (const tab of after) {
    const was = base.find((t) => t.id === tab.id);
    if (!was || was.data === tab.data) continue;
    for (const s of structuralSince(was.data, tab.data)) {
      const step = { k: "shape", tab: tab.id, ...s };
      steps.push(step); base = reshape(base, step);
    }
  }
  for (const t of base) if (!after.some((x) => x.id === t.id)) steps.push({ k: "tab-", id: t.id });
  after.forEach((tab, at) => {
    const was = base.find((t) => t.id === tab.id);
    // A new tab travels empty and is then filled, so a large one is cut into pieces like any other change.
    if (!was) { const empty = emptyData(); steps.push({ k: "tab+", id: tab.id, name: tab.name, at, note: toNote(empty) }, ...diffTab(tab.id, fromNote(toNote(empty)), tab.data)); return; }
    if (was.name !== tab.name) steps.push({ k: "name", id: tab.id, name: tab.name });
    steps.push(...diffTab(tab.id, was.data, tab.data));
  });
  const kept = applySteps(base, steps).map((t) => t.id), ids = after.map((t) => t.id);
  if (kept.join() !== ids.join()) steps.push({ k: "order", ids });
  return steps;
}

// ---------- edits made at the same time ----------
/** Where index `i` ends up after a structural step, or null when its row or column was deleted. */
const moved = (i, s) => (s.n > 0 ? (i >= s.at ? i + s.n : i) : i < s.at ? i : i < s.at - s.n ? null : i + s.n);

/** Re-aims a change written before someone else inserted or deleted rows or columns. */
export function rebase(steps, shapes) {
  return shapes.reduce((list, s) => list.map((step) => {
    if (step.tab !== s.tab) return step;
    const rows = s.axis === "r";
    if (step.k === "cells") return { ...step, c: step.c.flatMap(([r, c, v]) => { const i = moved(rows ? r : c, s); return i === null ? [] : [rows ? [i, c, v] : [r, i, v]]; }) };
    if (step.k === "fmt") return { ...step, f: step.f.flatMap(([key, value]) => { const [r, c] = key.split(",").map(Number), i = moved(rows ? r : c, s); return i === null ? [] : [[rows ? `${i},${c}` : `${r},${i}`, value]]; }) };
    return step;
  }), steps);
}

/**
 * The server's ordered changes, replayed. Each entry is {id, seen, client, steps}: `seen` is the last change its
 * author had when writing it, so later inserts and deletes by others can be allowed for. Everyone gets the same result.
 * `trail` describes changes already folded into `initial`, so later ones can still be re-aimed past them.
 */
export function createLog(initial, trail = []) {
  let book = initial;
  const entries = trail.map(([id, client, shapes = []]) => ({ id, client, shapes })), index = new Map(entries.map((e, i) => [e.id, i]));
  /** Inserts and deletes by other people that the author of a change had not seen when writing it. */
  const unseen = (seen, client, end) => entries.slice(index.has(seen) ? index.get(seen) + 1 : 0, end).filter((e) => e.client !== client).flatMap((e) => e.shapes);
  return {
    book: () => book,
    last: () => entries.at(-1)?.id ?? "",
    has: (id) => index.has(id),
    trail: () => entries.slice(-TRAIL).map((e) => (e.shapes.length ? [e.id, e.client, e.shapes] : [e.id, e.client])),
    /** The book with a person's own not-yet-confirmed changes on top. */
    view: (pending) => pending.reduce((b, p) => applySteps(b, rebase(p.steps, unseen(p.seen, p.client, entries.length))), book),
    /** @returns {object[]} the steps as they were actually applied. */
    push(entry) {
      if (index.has(entry.id)) return [];
      const steps = rebase(entry.steps, unseen(entry.seen, entry.client, entries.length));
      book = applySteps(book, steps);
      index.set(entry.id, entries.length);
      entries.push({ id: entry.id, client: entry.client, shapes: steps.filter((s) => s.k === "shape") });
      return steps;
    },
  };
}

// ---------- the starting copy ----------
export function packBook(book, trail) {
  const text = JSON.stringify({ ...toWorkbook(book), trail }), parts = [];
  for (let i = 0; i < text.length; i += PART) parts.push(text.slice(i, i + PART));
  return parts;
}
export function unpackShared(parts) {
  const saved = JSON.parse(parts.join(""));
  return { book: fromWorkbook(saved), trail: saved.trail ?? [] };
}
export const unpackBook = (parts) => unpackShared(parts).book;

/** A short mark of a sheet's content, to notice edits made where live changes don't reach. */
export function contentMark(note) {
  // The count of blank rows kept below the data is not content.
  const text = JSON.stringify(toWorkbook(fromWorkbook(note)), (key, value) => (key === "nRows" ? undefined : value));
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${text.length}:${(h >>> 0).toString(36)}`;
}
export { followRename };
