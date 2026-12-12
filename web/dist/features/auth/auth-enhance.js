import { authScreen, AUTH_LIMITS, USERNAME_RULES, PASSWORD_RULES } from "./auth-markup.js";

/* Behaviour for the sign-in / create-account screen. UI only: it never touches Firebase, endpoints or sessions. */
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g, ANGLE = /[<>]/;
let carryEmail = "", seen = null;
const screen = () => document.querySelector("[data-auth-screen]");
const trimmed = new Set(["email", "username", "displayName"]);

/** Strips control characters (and trims on commit) from one field. @param {HTMLInputElement} input Field. @param {boolean} commit Whether to trim. */
export function cleanField(input, commit = false) {
  const name = input.name; let v = input.value;
  let next = v.replace(CONTROL, "");
  if (name === "username") next = next.toLowerCase();
  if (commit && trimmed.has(name)) next = next.trim();
  if (name in AUTH_LIMITS) next = next.slice(0, AUTH_LIMITS[name]);
  if (next !== v) input.value = next;
  if (name === "username" || name === "displayName") input.setCustomValidity(ANGLE.test(next) ? "Please avoid the < and > characters." : "");
  return next;
}
function paintRules(input, rules) {
  const list = input.closest(".auth-field")?.querySelector(".auth-rules"); if (!list) return;
  for (const rule of rules) {
    const li = list.querySelector(`[data-rule="${rule.id}"]`), met = !!input.value && rule.test(input.value);
    if (!li || li.dataset.met === String(met)) continue;
    li.dataset.met = String(met); li.querySelector(".auth-sr").textContent = met ? " (met)" : " (not met)";
  }
}
function showInline(input, message) {
  const out = document.querySelector("#cloud-auth-error"); if (!out || !message) return;
  out.dataset.code = ""; out.textContent = message; input.setAttribute("aria-invalid", "true");
}
document.addEventListener("input", e => {
  const input = e.target; if (!(input instanceof HTMLInputElement) || !input.closest?.("[data-auth-screen]")) return;
  cleanField(input); input.removeAttribute("aria-invalid");
  if (input.name === "username") paintRules(input, USERNAME_RULES);
  if (input.name === "password") paintRules(input, PASSWORD_RULES);
});
document.addEventListener("focusout", e => { const input = e.target; if (input instanceof HTMLInputElement && input.closest?.("[data-auth-screen]") && input.type !== "password") cleanField(input, true); });
/* Capture before the account connection's submit handler: clean, trim, and show friendly messages. */
document.addEventListener("submit", e => {
  const form = e.target; if (form?.id !== "cloud-auth-form") return;
  for (const input of form.querySelectorAll("input")) {
    cleanField(input, true);
    if ((input.name === "username" || input.name === "displayName") && ANGLE.test(input.value)) { e.preventDefault(); e.stopImmediatePropagation(); input.focus(); showInline(input, "Please avoid the < and > characters in your username."); return; }
  }
}, true);
document.addEventListener("click", e => {
  const t = e.target;
  const reveal = t.closest?.("[data-auth-reveal]");
  if (reveal) { const input = reveal.parentElement.querySelector("input"), show = input.type === "password"; input.type = show ? "text" : "password"; reveal.textContent = show ? "Hide" : "Show"; reveal.setAttribute("aria-pressed", String(show)); reveal.setAttribute("aria-label", show ? "Hide password" : "Show password"); }
  if (t.closest?.("[data-auth-close]")) document.querySelector("#modal")?.close();
  const swap = t.closest?.("[data-auth-screen] [data-cloud-action='login'], [data-auth-screen] [data-cloud-action='signup']");
  if (swap) carryEmail = (swap.closest("[data-auth-screen]").querySelector('input[name="email"]')?.value || "").replace(CONTROL, "").trim().slice(0, AUTH_LIMITS.email);
}, true);
/** Shows the "no account" message with a path to create one. */
function notFound(out) {
  const msg = document.createElement("span"); msg.textContent = "No account found for this email. ";
  const go = document.createElement("button"); go.type = "button"; go.className = "auth-link"; go.dataset.cloudAction = "signup"; go.textContent = "Create an account to get started";
  out.replaceChildren(msg, go);
}
/* The account screen never scrolls: each side is scaled down when the window is too short for it. */
const MIN_SCALE = 0.6;
function fit() {
  const s = screen(); if (!s) return;
  const card = s.querySelector(".auth-card"), aside = s.querySelector(".auth-aside"); if (!card || !aside) return;
  const stacked = innerWidth <= 860;
  for (const el of [card, aside]) { el.style.zoom = ""; el.style.height = ""; el.style.minHeight = ""; }
  aside.style.minHeight = "0"; aside.style.alignSelf = "start";
  const asideNatural = aside.offsetHeight;
  aside.style.alignSelf = ""; aside.style.minHeight = "";
  if (!stacked && asideNatural > innerHeight) { aside.style.zoom = String(Math.max(MIN_SCALE, innerHeight / asideNatural)); aside.style.minHeight = `${asideNatural}px`; }
  // Size from the taller screen (create account), so switching between the two never changes the form's size.
  const probe = document.createElement("div");
  probe.innerHTML = authScreen("signup");
  const tall = probe.querySelector(".auth-card");
  tall.setAttribute("aria-hidden", "true"); tall.inert = true;
  tall.style.cssText = "position:absolute;visibility:hidden;height:auto";
  tall.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
  card.parentElement.append(tall);
  const natural = tall.offsetHeight, room = innerHeight - (stacked ? asideNatural : 0) - 24;
  tall.remove();
  if (natural > room) card.style.zoom = String(Math.max(MIN_SCALE, room / natural));
  card.style.height = `${natural > room ? natural : Math.max(natural, Math.min(660, room))}px`;
}
let width = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === width && document.activeElement?.matches?.("[data-auth-screen] input")) return; // phone keyboard opening
  width = innerWidth; fit();
});
new MutationObserver(() => {
  const s = screen();
  if (!s) { seen = null; return; }
  const out = s.querySelector("#cloud-auth-error");
  if (out && out.dataset.code === "auth/user-not-found" && s.dataset.authMode === "login" && !out.querySelector("button")) notFound(out);
  if (s === seen) return;
  seen = s;
  const email = s.querySelector('input[name="email"]'), first = s.querySelector("input");
  if (carryEmail && email) email.value = carryEmail;
  carryEmail = "";
  requestAnimationFrame(() => { fit(); first?.focus({ preventScroll: true }); });
  document.fonts?.ready.then(fit);
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-code"] });
