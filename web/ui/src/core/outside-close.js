/* A press that starts and ends outside an open <dialog> closes it, the same way Escape does,
   so anything that blocks Escape (a save in progress) blocks this too. */
const outside = (dialog, e) => {
  const r = dialog.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};

// Drop-down menus built on <details>. Sections a page folds open (FAQ answers, data tables) are not menus and stay put.
const MENUS = "details.sx-menu,details.doc-menu,details.doc-compact-more,details.project-icon-picker";
const closeMenus = (doc, keep) => { for (const menu of doc.querySelectorAll(MENUS)) if (menu.open && !(keep && menu.contains(keep))) menu.open = false; };

/** Moves a menu's panel sideways so none of it hangs off the screen. */
function keepOnScreen(menu) {
  const panel = menu.querySelector(":scope > :not(summary)"); if (!panel?.getBoundingClientRect) return;
  panel.style.translate = "";
  const box = panel.getBoundingClientRect(), width = menu.ownerDocument.documentElement.clientWidth;
  const shift = box.right > width - 8 ? width - 8 - box.right : box.left < 8 ? 8 - box.left : 0;
  if (shift) panel.style.translate = `${Math.round(shift)}px 0`;
}

export function startOutsideClose(doc = document) {
  let pressed = null;
  const down = (e) => {
    const d = e.target;
    closeMenus(doc, d); // a press anywhere else closes a menu
    pressed = d instanceof HTMLDialogElement && d.open && e.button === 0 && outside(d, e) ? d : null;
  };
  const up = (e) => {
    const d = pressed; pressed = null;
    if (!d || e.target !== d || !d.open || !outside(d, e)) return; // a drag that began inside is not a dismissal
    if (d.requestClose) d.requestClose();
    else if (d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close();
  };
  // One menu at a time, also when opened from the keyboard; Escape closes it.
  const opened = (e) => { if (e.target.open && e.target.matches?.(MENUS)) { closeMenus(doc, e.target); keepOnScreen(e.target); } };
  const escape = (e) => { if (e.key === "Escape") closeMenus(doc); };
  doc.addEventListener("toggle", opened, true); doc.addEventListener("keydown", escape, true);
  doc.addEventListener("pointerdown", down, true);
  doc.addEventListener("click", up, true);
  return () => { doc.removeEventListener("toggle", opened, true); doc.removeEventListener("keydown", escape, true); doc.removeEventListener("pointerdown", down, true); doc.removeEventListener("click", up, true); };
}
