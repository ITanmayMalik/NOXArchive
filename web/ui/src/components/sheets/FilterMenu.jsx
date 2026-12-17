import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { colName } from "../../pages/sheets/formula.js";
import { columnValues } from "../../pages/sheets/filter.js";
import { sortByColumn } from "../../pages/sheets/model.js";

/** The dropdown on a filtered header cell: sort the filtered rows, or switch values off. */
export default function FilterMenu({ store, col, box, onClose }) {
  const data = store.get(), filter = data.filter, el = useRef(null);
  const [values] = useState(() => columnValues(data, store.evaluator(), col));
  const [off, setOff] = useState(() => new Set(filter.hide[col] ?? [])), [query, setQuery] = useState("");
  useEffect(() => {
    const away = (e) => { if (!el.current.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", away, true);
    return () => document.removeEventListener("mousedown", away, true);
  }, [onClose]);
  const shown = values.filter((v) => (v || "(Blanks)").toLowerCase().includes(query.toLowerCase()));
  const set = (list, on) => setOff((prev) => { const next = new Set(prev); list.forEach((v) => (on ? next.delete(v) : next.add(v))); return next; });
  const apply = () => {
    const hide = { ...filter.hide };
    if (off.size) hide[col] = [...off]; else delete hide[col];
    store.set({ ...store.get(), filter: { ...filter, hide } }); onClose();
  };
  const sort = (dir) => { store.set(sortByColumn(store.get(), col, dir, { from: filter.r1 + 1, to: filter.r2 }, store.evaluator())); onClose(); };
  return createPortal(
    <div ref={el} className="sx-filter-menu" role="dialog" aria-label={`Filter column ${colName(col)}`} style={{ left: Math.max(8, Math.min(box.left, window.innerWidth - 256)), top: Math.max(8, Math.min(box.bottom + 4, window.innerHeight - 380)) }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "Enter" && e.target.type !== "button") apply(); e.stopPropagation(); }}>
      <button type="button" onClick={() => sort("asc")}>Sort A to Z</button>
      <button type="button" onClick={() => sort("desc")}>Sort Z to A</button>
      <button type="button" onClick={() => { store.set({ ...store.get(), filter: null }); onClose(); }}>Remove filter</button>
      <input autoFocus aria-label="Search values" placeholder="Search values" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="sx-filter-all"><button type="button" onClick={() => set(shown, true)}>Select all</button><button type="button" onClick={() => set(shown, false)}>Clear</button></div>
      <div className="sx-filter-values">
        {shown.slice(0, 500).map((v) => <label key={v}><input type="checkbox" checked={!off.has(v)} onChange={(e) => set([v], e.target.checked)} /><span>{v || "(Blanks)"}</span></label>)}
        {shown.length > 500 && <p>{shown.length - 500} more. Search to narrow them down.</p>}
        {!shown.length && <p>No matching values.</p>}
      </div>
      <div className="sx-filter-actions"><button type="button" onClick={onClose}>Cancel</button><button type="button" className="is-primary" onClick={apply}>Apply</button></div>
    </div>, document.body);
}
