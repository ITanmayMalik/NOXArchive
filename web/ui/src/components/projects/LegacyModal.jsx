import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { icon } from "../../../../dist/icons.js";
import { markupNodes } from "./markup.js";

/** Fills the shell's #modal dialog the way the legacy dialog() helper does: heading with close button, then body.
 * The native dialog is opened on mount and its content is removed on unmount.
 * @param {object} props Title, optional class for #modal, close handler and body.
 * @returns {JSX.Element|null} Portal into #modal. */
export default function LegacyModal({ title, className = "", onClose, children }) {
  const modal = document.getElementById("modal");
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!modal) return undefined;
    const handleClose = () => closeRef.current?.();
    if (className) modal.classList.add(className);
    modal.addEventListener("close", handleClose);
    if (!modal.open) modal.showModal();
    modal.querySelector("input,textarea,select")?.focus({ preventScroll: true });
    return () => {
      modal.removeEventListener("close", handleClose);
      if (className) modal.classList.remove(className);
      if (modal.open) modal.close();
    };
  }, [modal, className]);

  if (!modal) return null;
  return createPortal(
    <>
      <div className="modal-heading">
        <h2 id="modal-title">{title}</h2>
        <button className="icon-button" data-action="close-modal" aria-label="Close dialog" onClick={() => modal.close()}>
          {markupNodes(icon("close"))}
        </button>
      </div>
      {children}
    </>,
    modal,
  );
}
