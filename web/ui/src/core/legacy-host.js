// Small host helpers the framework-free legacy modules expect: an openDialog(title, bodyHtml) and a toast.
import { esc } from "../../../dist/store.js";
import { icon } from "../../../dist/icons.js";
let timer;
/** Opens the shell's native #modal the way the legacy dialog() helper did. @param {string} title Heading. @param {string} body Trusted markup produced by legacy modules. */
export function openDialog(title, body) {
  const modal = document.getElementById("modal"); if (!modal) return;
  modal.classList.remove("command-palette");
  modal.innerHTML = `<div class="modal-heading"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" data-action="close-modal" aria-label="Close dialog">${icon("close")}</button></div>${body}`;
  if (!modal.open) modal.showModal();
  modal.querySelector("input,textarea,select")?.focus({ preventScroll: true });
}
/** Shows a short message in the shell's live #toast region. @param {string} message Plain text. */
export function toast(message) {
  const el = document.getElementById("toast"); if (!el) return;
  el.innerHTML = `<span>${esc(message)}</span>`; el.classList.add("visible");
  clearTimeout(timer); timer = setTimeout(() => el.classList.remove("visible"), 3000);
}
