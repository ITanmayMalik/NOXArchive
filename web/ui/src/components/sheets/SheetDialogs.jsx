import { useState } from "react";
import Modal from "../docs/Modal.jsx";
import { colName, cellName, quoteSheet, createEvaluator, displayText } from "../../pages/sheets/formula.js";
import { setCells, setFormat, rangeOf, keyOf, rawAt, usedBounds } from "../../pages/sheets/model.js";
import { RULE_OPS, RULE_COLORS, MAX_RULES, isName } from "../../pages/sheets/rules.js";
import { rangeText, parseRange } from "../../pages/sheets/charts.js";

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const Buttons = ({ onClose, ok = "Apply", disabled }) => <div className="sx-form-row"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button type="submit" className="button primary" disabled={disabled}>{ok}</button></div>;

/** A range typed as A1:B5. */
function useRange(start) {
  const [text, setText] = useState(rangeText(start));
  return [parseRange(text), <label key="range">Cells<input value={text} onChange={(e) => setText(e.target.value)} /></label>];
}

function RuleDialog({ store, range, onClose }) {
  const data = store.get(), [target, field] = useRange(range);
  const [op, setOp] = useState("gt"), [a, setA] = useState(""), [b, setB] = useState(""), [color, setColor] = useState("green");
  const needs = ["gt", "lt", "eq", "ne", "between", "contains"].includes(op);
  const save = (e) => {
    e.preventDefault(); if (!target) return;
    store.set({ ...store.get(), rules: [...(store.get().rules ?? []), { id: crypto.randomUUID(), ...target, op, a, b, color }].slice(-MAX_RULES) }); onClose();
  };
  return <Modal title="Conditional formatting" onClose={onClose}><form className="sx-form" onSubmit={save}>
    {data.rules?.length > 0 && <ul>{data.rules.map((r) => <li key={r.id}><span>{rangeText(r)} · {RULE_OPS.find(([k]) => k === r.op)?.[1].toLowerCase()} {r.a}{r.op === "between" ? ` and ${r.b}` : ""} · {r.color}</span>
      <button type="button" className="button secondary" onClick={() => store.set({ ...store.get(), rules: store.get().rules.filter((x) => x.id !== r.id) })}>Remove</button></li>)}</ul>}
    {field}
    <div className="sx-form-row"><label>When<select value={op} onChange={(e) => setOp(e.target.value)}>{RULE_OPS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label>
      {needs && <label>Value<input required value={a} onChange={(e) => setA(e.target.value)} /></label>}
      {op === "between" && <label>And<input required value={b} onChange={(e) => setB(e.target.value)} /></label>}
      <label>Colour<select value={color} onChange={(e) => setColor(e.target.value)}>{RULE_COLORS.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></label></div>
    <Buttons onClose={onClose} ok="Add rule" disabled={!target} />
  </form></Modal>;
}

function ListDialog({ store, sel, hidden, onClose }) {
  const data = store.get(), range = rangeOf(sel);
  const [text, setText] = useState((data.fmt[keyOf(sel.ar, sel.ac)]?.dv ?? []).join("\n"));
  const save = (e) => {
    e.preventDefault();
    const options = [...new Set(text.split(/\n|,/).map((v) => v.trim()).filter(Boolean))];
    store.set(setFormat(store.get(), range, { dv: options }, hidden)); onClose();
  };
  return <Modal title="Dropdown list" onClose={onClose}><form className="sx-form" onSubmit={save}>
    <p className="muted">For {rangeText(range)}. One choice per line, or separated by commas. Leave empty to remove the list.</p>
    <label>Choices<textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} /></label>
    <Buttons onClose={onClose} />
  </form></Modal>;
}

function NoteDialog({ store, sel, onClose }) {
  const [text, setText] = useState(store.get().fmt[keyOf(sel.ar, sel.ac)]?.note ?? "");
  const save = (e) => { e.preventDefault(); store.set(setFormat(store.get(), { r1: sel.ar, c1: sel.ac, r2: sel.ar, c2: sel.ac }, { note: text })); onClose(); };
  return <Modal title={`Comment on ${cellName(sel.ar, sel.ac)}`} onClose={onClose}><form className="sx-form" onSubmit={save}>
    <label>Comment<textarea autoFocus rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label>
    <p className="muted">Leave empty to remove the comment.</p>
    <Buttons onClose={onClose} ok="Save" />
  </form></Modal>;
}

function NamesDialog({ store, tabs, range, onClose }) {
  const [name, setName] = useState(""), [target, field] = useRange(range);
  const data = store.get();
  const taken = tabs.some((t) => (t.store.get().names ?? []).some((n) => n.name.toLowerCase() === name.toLowerCase()));
  const save = (e) => { e.preventDefault(); if (!target || !isName(name) || taken) return; store.set({ ...store.get(), names: [...(store.get().names ?? []), { name, ...target }] }); onClose(); };
  return <Modal title="Named ranges" onClose={onClose}><form className="sx-form" onSubmit={save}>
    {data.names?.length > 0 && <ul>{data.names.map((n) => <li key={n.name}><span><b>{n.name}</b> · {rangeText(n)}</span>
      <button type="button" className="button secondary" onClick={() => store.set({ ...store.get(), names: store.get().names.filter((x) => x.name !== n.name) })}>Remove</button></li>)}</ul>}
    <label>Name<input value={name} maxLength={40} placeholder="Sales" onChange={(e) => setName(e.target.value)} /></label>
    {field}
    <p className="muted">{name && !isName(name) ? "Use letters, numbers and _, starting with a letter, and not a cell address." : taken ? "That name is already used." : "Then write formulas such as =SUM(Sales)."}</p>
    <Buttons onClose={onClose} ok="Add name" disabled={!target || !isName(name) || taken} />
  </form></Modal>;
}

/** Writes a PIVOT formula on a new tab, so the summary follows the data. */
function PivotDialog({ store, tab, range, onPivot, onClose }) {
  const data = store.get(), used = usedBounds(data), picked = range.r1 !== range.r2 || range.c1 !== range.c2 ? range : { r1: 0, c1: 0, r2: Math.max(used.rMax, 0), c2: Math.max(used.cMax, 0) };
  const [target, field] = useRange(picked);
  const ev = createEvaluator(data.rows);
  const heads = target ? Array.from({ length: target.c2 - target.c1 + 1 }, (_, i) => displayText(ev.value(target.r1, target.c1 + i)) || `Column ${colName(target.c1 + i)}`) : [];
  // Start with the last column that holds numbers, the usual thing to add up.
  const numeric = () => { for (let c = picked.c2; c >= picked.c1; c--) if (typeof ev.value(picked.r1 + 1, c) === "number") return c - picked.c1 + 1; return Math.min(2, picked.c2 - picked.c1 + 1); };
  const [down, setDown] = useState(1), [values, setValues] = useState(numeric), [how, setHow] = useState("SUM"), [across, setAcross] = useState(0);
  const options = heads.map((h, i) => <option key={i} value={i + 1}>{h}</option>);
  const save = (e) => {
    e.preventDefault(); if (!target) return;
    const ref = `${quoteSheet(tab.name)}!${cellName(target.r1, target.c1)}:${cellName(target.r2, target.c2)}`;
    onPivot(`=PIVOT(${ref},${down},${values},"${how}"${across ? `,${across}` : ""})`); onClose();
  };
  return <Modal title="Pivot table" onClose={onClose}><form className="sx-form" onSubmit={save}>
    {field}<p className="muted">The first row of these cells is used as the headings.</p>
    <div className="sx-form-row"><label>Group rows by<select value={down} onChange={(e) => setDown(Number(e.target.value))}>{options}</select></label>
      <label>Values from<select value={values} onChange={(e) => setValues(Number(e.target.value))}>{options}</select></label></div>
    <div className="sx-form-row"><label>Summarise by<select value={how} onChange={(e) => setHow(e.target.value)}>{["SUM", "COUNT", "AVERAGE", "MIN", "MAX"].map((h) => <option key={h} value={h}>{cap(h.toLowerCase())}</option>)}</select></label>
      <label>Across columns<select value={across} onChange={(e) => setAcross(Number(e.target.value))}><option value={0}>None</option>{options}</select></label></div>
    <Buttons onClose={onClose} ok="Create on a new tab" disabled={!target || heads.length < 2} />
  </form></Modal>;
}

/** A checkbox cell is TRUE or FALSE text with a box drawn over it. */
export function addCheckboxes(store, range, hidden) {
  const before = store.get(), next = setFormat(before, range, { ck: true }, hidden), edits = [];
  for (let r = range.r1; r <= range.r2; r++) for (let c = range.c1; c <= range.c2; c++) if (next.fmt[keyOf(r, c)]?.ck && !rawAt(next, r, c)) edits.push({ r, c, v: "FALSE" });
  store.set(setCells(next, edits));
}

const DIALOGS = { rule: RuleDialog, list: ListDialog, note: NoteDialog, names: NamesDialog, pivot: PivotDialog };
export default function SheetDialog({ kind, ...props }) {
  const View = DIALOGS[kind];
  return View ? <View {...props} /> : null;
}
