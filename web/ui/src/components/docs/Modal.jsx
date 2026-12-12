import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";

/** Renders into the shell's native <dialog id="modal"> so legacy modal CSS applies unchanged. */
export default function Modal({ title, onClose, busy = false, children }) {
  const el = document.getElementById("modal"), close = useRef(onClose), blocked = useRef(busy);
  close.current = onClose; blocked.current = busy;
  useLayoutEffect(() => {
    const done = () => close.current(), cancel = (e) => { if (blocked.current) e.preventDefault(); };
    if (!el.open) el.showModal();
    el.addEventListener("close", done); el.addEventListener("cancel", cancel);
    return () => { el.removeEventListener("close", done); el.removeEventListener("cancel", cancel); if (el.open) el.close(); };
  }, [el]);
  return createPortal(<>
    <div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button" data-action="close-modal" aria-label="Close dialog" disabled={busy} onClick={onClose}><Icon name="close" /></button></div>
    {children}
  </>, el);
}
