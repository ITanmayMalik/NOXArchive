/** Updates a container to match new markup while keeping every unchanged element in place, so hover states, running animations and measured indicators survive a re-render. */
function sync(from, to) {
  const a = [...from.childNodes], b = [...to.childNodes];
  for (let i = 0; i < b.length; i++) {
    const old = a[i], next = b[i];
    if (!old) { from.appendChild(next); continue; }
    if (old.isEqualNode(next)) continue;
    if (old.nodeType === 1 && next.nodeType === 1 && old.nodeName === next.nodeName && old.id === next.id && !/^(TEXTAREA|INPUT|SELECT|DIALOG|IFRAME|CANVAS)$/.test(old.nodeName)) {
      for (const { name } of [...old.attributes]) if (!next.hasAttribute(name) && name !== "style" && name !== "class" && name !== "data-selection-motion") old.removeAttribute(name);
      for (const { name, value } of [...next.attributes]) if (old.getAttribute(name) !== value) { if (name === "class") syncClass(old, value); else old.setAttribute(name, value); }
      if (!next.hasAttribute("class") && old.hasAttribute("class") && !old.dataset.keepClass) syncClass(old, "");
      sync(old, next);
    } else if (old.nodeType === 3 && next.nodeType === 3) old.nodeValue = next.nodeValue;
    else old.replaceWith(next);
  }
  while (from.childNodes.length > b.length) from.lastChild.remove();
}
/** Applies a class list while leaving classes added by motion scripts (indicator state) untouched. */
function syncClass(el, value) {
  const want = new Set(value.split(/\s+/).filter(Boolean)), keep = new Set(["has-indicator", "no-ind-anim", "nav-pill", "nav-pill-ready", "nox-slider", "nox-slider-ready", "nox-slider-item", "nox-slider-target"]);
  for (const c of [...el.classList]) if (!want.has(c) && !keep.has(c)) el.classList.remove(c);
  for (const c of want) el.classList.add(c);
}
/** @param {Element} container Element to update. @param {string} html New inner markup. */
export function morphInto(container, html) {
  const template = document.createElement("template"); template.innerHTML = html;
  sync(container, template.content);
}
