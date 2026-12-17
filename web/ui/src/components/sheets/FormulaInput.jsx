import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FUNCTION_DOCS } from "../../pages/sheets/functions.js";
import { accept, canPoint, formulaContext, suggestions } from "../../pages/sheets/autocomplete.js";

const CLOSED = { list: [], index: 0, hint: null, box: null };

/**
 * A text input that understands formulas: it suggests function names, shows the arguments of the one being typed, and
 * lets the grid write cell addresses into it. Uncontrolled, so typing never re-renders the grid.
 * `pointRef` holds the focused formula input's {canPoint(), point(address)}.
 */
export default function FormulaInput({ inputRef, initial, pointRef, onText, onKeyDown, onFocus, onBlur, ...props }) {
  const el = useRef(null), last = useRef(null), [menu, setMenu] = useState(CLOSED);
  useImperativeHandle(inputRef, () => el.current, []);

  function refresh() {
    const input = el.current; if (!input) return;
    const text = input.value, caret = input.selectionStart ?? text.length;
    const list = suggestions(text, caret), context = formulaContext(text, caret);
    const hint = !list.length && context?.call ? FUNCTION_DOCS.find((d) => d[0] === context.call.name) : null;
    if (!list.length && !hint) { setMenu((m) => (m === CLOSED ? m : CLOSED)); return; }
    const r = input.getBoundingClientRect(), up = r.bottom + 280 > window.innerHeight;
    setMenu({ list, index: 0, hint: hint && { doc: hint, arg: context.call.arg }, box: { left: Math.min(r.left, window.innerWidth - 340), ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) } });
  }
  const changed = () => { refresh(); onText?.(el.current.value); };
  const choose = (name) => {
    const input = el.current, next = accept(input.value, input.selectionStart, name);
    input.value = next.text; input.setSelectionRange(next.caret, next.caret); input.focus(); changed();
  };

  const api = useRef(null);
  api.current ||= {
    canPoint() {
      const input = el.current; if (!input || document.activeElement !== input) return false;
      const caret = input.selectionStart, p = last.current;
      return canPoint(input.value, caret) || (!!p && caret === p.start + p.text.length && input.value.slice(p.start, caret) === p.text && input.value[0] === "=");
    },
    /** `again` replaces the address just written, which is how dragging turns A1 into A1:B3. */
    point(address, again = false) {
      const input = el.current, value = input.value, p = last.current;
      const replace = p && value.slice(p.start, p.start + p.text.length) === p.text && (again || input.selectionStart === p.start + p.text.length) && !/[=(,+\-*/^&<>:]\s*$/.test(value.slice(0, input.selectionStart));
      const start = replace ? p.start : input.selectionStart, end = replace ? p.start + p.text.length : input.selectionEnd;
      input.value = value.slice(0, start) + address + value.slice(end);
      input.setSelectionRange(start + address.length, start + address.length);
      last.current = { start, text: address }; changed();
    },
  };

  useLayoutEffect(() => {
    if (initial === undefined) return;
    const input = el.current; input.value = initial; input.focus(); input.setSelectionRange(initial.length, initial.length); changed();
  }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => { if (pointRef.current === api.current) pointRef.current = null; }, [pointRef]);

  // The list is long, so the highlighted name stays in view while arrowing through it.
  useLayoutEffect(() => { document.querySelector('.sx-suggest [aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [menu.index]);

  const keys = (e) => {
    if (menu.list.length) {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step) { e.preventDefault(); e.stopPropagation(); setMenu((m) => ({ ...m, index: (m.index + step + m.list.length) % m.list.length })); return; }
      if (e.key === "Tab" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); choose(menu.list[menu.index][0]); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setMenu(CLOSED); return; }
    }
    onKeyDown?.(e);
  };

  return <>
    <input {...props} ref={el} spellCheck={false} autoComplete="off" onInput={changed} onClick={refresh}
      onKeyDown={keys} onKeyUp={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") refresh(); }}
      onFocus={(e) => { pointRef.current = api.current; onFocus?.(e); }}
      onBlur={(e) => { if (pointRef.current === api.current) pointRef.current = null; setMenu(CLOSED); onBlur?.(e); }} />
    {menu.box && createPortal(
      <div className="sx-suggest" style={menu.box} onMouseDown={(e) => e.preventDefault()}>
        {menu.list.length > 0 && <ul role="listbox" aria-label="Functions">{menu.list.map(([name, args, about], i) => (
          <li key={name} role="option" aria-selected={i === menu.index} onClick={() => choose(name)}><b>{name}</b><span>{i === menu.index ? `${name}(${args}) · ${about}` : about}</span></li>))}</ul>}
        {menu.hint && <p><b>{menu.hint.doc[0]}</b>({menu.hint.doc[1].split(", ").map((a, i, all) => <span key={i} data-now={i === Math.min(menu.hint.arg, all.length - 1) || undefined}>{i ? ", " : ""}{a}</span>)})<small>{menu.hint.doc[2]}</small></p>}
      </div>, document.body)}
  </>;
}
