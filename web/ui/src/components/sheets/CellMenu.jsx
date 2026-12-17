import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** The right-click menu of the grid. `items` are [label, action, disabled] rows; null draws a divider. */
export default function CellMenu({ at, items, onClose }) {
  const el = useRef(null), [place, setPlace] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const box = el.current.getBoundingClientRect();
    setPlace({ left: Math.max(8, Math.min(at.x, window.innerWidth - box.width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - box.height - 8)) });
    el.current.querySelector("button:not(:disabled)")?.focus();
  }, [at]);
  useEffect(() => {
    const away = (e) => { if (!el.current.contains(e.target)) onClose(); };
    document.addEventListener("pointerdown", away, true); window.addEventListener("resize", onClose);
    return () => { document.removeEventListener("pointerdown", away, true); window.removeEventListener("resize", onClose); };
  }, [onClose]);
  const onKeyDown = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const list = [...el.current.querySelectorAll("button:not(:disabled)")], i = list.indexOf(document.activeElement);
    list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
  };
  return createPortal(
    <div ref={el} className="sx-filter-menu sx-context" role="menu" style={place} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}>
      {items.map((item, i) => (item
        ? <button key={item[0]} type="button" role="menuitem" disabled={item[2]} onClick={() => { onClose(); item[1](); }}>{item[0]}</button>
        : <hr key={i} />))}
    </div>, document.body);
}
