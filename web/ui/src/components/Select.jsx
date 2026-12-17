import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./select.css";

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * A quiet drop-down in place of the browser's boxed <select>: text and a small arrow until it is opened, then a soft
 * menu. Arrow keys, Home, End, typing a name, Enter and Escape all work.
 * @param {object} props
 * @param {string} props.label Accessible name and tooltip.
 * @param {string} props.value Chosen value.
 * @param {{value:string,label:string,style?:object}[]} props.options Menu entries.
 * @param {(value:string)=>void} props.onChange Receives the picked value.
 * @param {string} [props.placeholder] Shown when nothing matches the value.
 * @param {string} [props.id] Kept on the button for labels and scripts.
 */
export default function Select({ label, value, options, onChange, placeholder, id, className = "" }) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0), [place, setPlace] = useState(null);
  const button = useRef(null), list = useRef(null), typed = useRef({ text: "", at: 0 }), listId = useId();
  const chosen = options.find((o) => o.value === value);
  const show = () => { setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const close = (refocus) => { setOpen(false); setPlace(null); if (refocus) button.current?.focus({ preventScroll: true }); };
  const pick = (option) => { close(false); onChange(option.value); };

  useLayoutEffect(() => {
    if (!open) return;
    const box = button.current.getBoundingClientRect(), menu = list.current, height = menu.scrollHeight + 12;
    const below = innerHeight - box.bottom - 12, above = box.top - 12, up = below < Math.min(height, 260) && above > below;
    const room = Math.min(360, up ? above : below);
    setPlace({ left: clamp(box.left, 8, innerWidth - menu.offsetWidth - 8), top: up ? box.top - Math.min(height, room) - 4 : box.bottom + 4, maxHeight: room, minWidth: box.width });
  }, [open]);
  useEffect(() => { if (open && place) list.current?.children[active]?.scrollIntoView({ block: "nearest" }); }, [open, place, active]);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!list.current?.contains(e.target) && !button.current?.contains(e.target)) close(false); };
    const moved = (e) => { if (!list.current?.contains(e.target)) close(false); };
    document.addEventListener("pointerdown", outside, true); addEventListener("resize", moved); addEventListener("scroll", moved, true);
    return () => { document.removeEventListener("pointerdown", outside, true); removeEventListener("resize", moved); removeEventListener("scroll", moved, true); };
  }, [open]);

  const keys = (e) => {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); } return; }
    const to = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); setActive(clamp(to, 0, options.length - 1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (options[active]) pick(options[active]); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === "Tab") close(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now(), text = (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text, at: now };
      const found = options.findIndex((o) => String(o.label).toLowerCase().startsWith(text));
      if (found >= 0) setActive(found);
    }
  };

  return (
    <>
      <button ref={button} type="button" id={id} className={`nox-select ${className}`} title={label} role="combobox" aria-label={label}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onMouseDown={(e) => e.preventDefault()} onClick={() => (open ? close(true) : show())} onKeyDown={keys}>
        <span>{chosen?.label ?? placeholder ?? value}</span>
        <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M0 0h10L5 6z" fill="currentColor" /></svg>
      </button>
      {open && createPortal(
        <ul ref={list} id={listId} className="nox-select-menu" role="listbox" aria-label={label} style={place ?? { visibility: "hidden" }} onMouseDown={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o.value === value} data-active={i === active || undefined} data-value={o.value}
              style={o.style} onPointerMove={() => i !== active && setActive(i)} onClick={() => pick(o)}>{o.label}</li>
          ))}
        </ul>, document.body)}
    </>
  );
}
