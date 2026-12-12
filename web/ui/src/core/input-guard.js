// App-wide safety net for typed input: every text field gets a length cap unless a specific one is set,
// and control characters (except tab/newline in multi-line boxes) are stripped as people type or paste.
const DEFAULT_CAPS = { text: 200, search: 200, url: 500, tel: 40, email: 254, password: 128, textarea: 5000 };
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const capFor = (el) => (el.tagName === "TEXTAREA" ? DEFAULT_CAPS.textarea : DEFAULT_CAPS[el.type || "text"]);
function guard(el) {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.dataset.guarded) return;
  const cap = capFor(el); if (!cap) return; // checkbox, radio, file, number, date, range ...
  el.dataset.guarded = "1";
  if (!el.hasAttribute("maxlength")) el.setAttribute("maxlength", String(cap));
}
/** Starts watching the document; safe to call once. */
export function startInputGuard() {
  if (window.__noxInputGuard) return; window.__noxInputGuard = true;
  document.querySelectorAll("input,textarea").forEach(guard);
  new MutationObserver((records) => { for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) { guard(n); n.querySelectorAll?.("input,textarea").forEach(guard); } })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("input", (e) => {
    const el = e.target; if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !capFor(el)) return;
    const clean = el.value.replace(CONTROL, ""); if (clean !== el.value) { const pos = el.selectionStart; el.value = clean; try { el.setSelectionRange(pos, pos); } catch {} }
  }, true);
}
