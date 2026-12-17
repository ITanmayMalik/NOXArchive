import { useState } from "react";
import { MAX_TABS, TAB_NAME_MAX } from "../../pages/sheets/workbook.js";

/** The sheet tabs along the bottom. */
export default function TabStrip({ tabs, active, keepFocus, onSelect, onAdd, onRename, onDuplicate, onDelete, onMove, deleted, onRestore }) {
  const [renaming, setRenaming] = useState(null), [menu, setMenu] = useState(false);
  const at = tabs.findIndex((t) => t.id === active);
  const done = (e) => { if (renaming && e.target.value.trim()) onRename(renaming, e.target.value); setRenaming(null); };
  const run = (fn) => () => { setMenu(false); fn(); };
  const keys = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const next = tabs[(at + d + tabs.length) % tabs.length];
    onSelect(next.id, false);
    requestAnimationFrame(() => document.querySelector(`[data-sheet-tab="${next.id}"]`)?.focus());
  };
  return (
    <div className="sx-tabbar">
      <button type="button" className="sx-tool" aria-label="Add a sheet" title="Add a sheet" disabled={tabs.length >= MAX_TABS} onClick={onAdd}>+</button>
      <div className="sx-tabs" role="tablist" aria-label="Sheets" onKeyDown={keys}>
        {tabs.map((t) => (renaming === t.id
          ? <input key={t.id} autoFocus className="sx-tab-name" aria-label="Sheet name" maxLength={TAB_NAME_MAX} defaultValue={t.name} onFocus={(e) => e.target.select()} onBlur={done}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") done(e); if (e.key === "Escape") setRenaming(null); }} />
          : <button key={t.id} type="button" role="tab" aria-selected={t.id === active} tabIndex={t.id === active ? 0 : -1} data-sheet-tab={t.id} title="Double-click to rename"
              onMouseDown={(e) => { if (keepFocus?.()) e.preventDefault(); }} onClick={() => onSelect(t.id)} onDoubleClick={() => setRenaming(t.id)} onContextMenu={(e) => { e.preventDefault(); onSelect(t.id); setMenu(true); }}>{t.name}</button>))}
      </div>
      <div className="sx-tab-menu">
        <button type="button" className="sx-tool" aria-label="Sheet options" title="Sheet options" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>⋯</button>
        {menu && <div className="sx-menu-panel" onKeyDown={(e) => { if (e.key === "Escape") setMenu(false); }} onMouseLeave={() => setMenu(false)}>
          <button type="button" onClick={run(() => setRenaming(active))}>Rename</button>
          <button type="button" disabled={tabs.length >= MAX_TABS} onClick={run(() => onDuplicate(active))}>Duplicate</button>
          <button type="button" disabled={at <= 0} onClick={run(() => onMove(active, -1))}>Move left</button>
          <button type="button" disabled={at >= tabs.length - 1} onClick={run(() => onMove(active, 1))}>Move right</button>
          <button type="button" disabled={tabs.length < 2} onClick={run(() => onDelete(active))}>Delete</button>
        </div>}
      </div>
      {deleted && <span className="sx-undo" role="status">Deleted {deleted.tab.name} <button type="button" onClick={onRestore}>Undo</button></span>}
    </div>
  );
}
