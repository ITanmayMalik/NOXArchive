/* A press that starts and ends outside an open <dialog> closes it, the same way Escape does,
   so anything that blocks Escape (a save in progress) blocks this too. */
const outside = (dialog, e) => {
  const r = dialog.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};

export function startOutsideClose(doc = document) {
  let pressed = null;
  const down = (e) => {
    const d = e.target;
    pressed = d instanceof HTMLDialogElement && d.open && e.button === 0 && outside(d, e) ? d : null;
  };
  const up = (e) => {
    const d = pressed; pressed = null;
    if (!d || e.target !== d || !d.open || !outside(d, e)) return; // a drag that began inside is not a dismissal
    if (d.requestClose) d.requestClose();
    else if (d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close();
  };
  doc.addEventListener("pointerdown", down, true);
  doc.addEventListener("click", up, true);
  return () => { doc.removeEventListener("pointerdown", down, true); doc.removeEventListener("click", up, true); };
}
