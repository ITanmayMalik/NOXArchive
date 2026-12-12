// NOX Archive motion layer: progressive enhancement, no dependencies, honors prefers-reduced-motion.
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const main = document.querySelector("#main");
const ORDER = ["home", "projects", "docs", "insights", "chats"];
const page = () => (location.hash.replace(/^#\/?/, "").split(/[/?]/)[0] || "home");
let lastPage = page(), busy = false;

/* 02 Tab indicator: one sliding pill that survives re-renders by remembering the previous position. */
const TABS = ".project-workspace-tabs,.jira-view-tabs,.home-tabs,.chat-tabs,.center-tabs,.account-tabs,.calendar-provider-tabs,.plan-cycle";
const tabMemory = new Map();
function tabs() {
  document.querySelectorAll(TABS).forEach(bar => {
    const active = bar.querySelector('[aria-selected="true"],[aria-current="page"],.active,[aria-pressed="true"],button.selected');
    if (!active) return;
    bar.classList.add("has-indicator"); if (getComputedStyle(bar).position === "static") bar.style.position = "relative";
    const b = bar.getBoundingClientRect(), a = active.getBoundingClientRect();
    if (!a.width) { const n = +(bar.dataset.indTry || 0); if (n < 12) { bar.dataset.indTry = n + 1; setTimeout(tabs, 100); } return; }
    bar.dataset.indTry = 0;
    const to = { x: a.left - b.left + bar.scrollLeft, w: a.width }, key = bar.className.split(" ")[0], from = tabMemory.get(key) || to;
    tabMemory.set(key, to);
    if (!reduce.matches && bar.style.getPropertyValue("--ind-x") !== "" && (from.x !== to.x || from.w !== to.w)) { bar.style.setProperty("--ind-x", to.x + "px"); bar.style.setProperty("--ind-w", to.w + "px"); return; }
    if (reduce.matches || (from.x === to.x && from.w === to.w)) { bar.style.setProperty("--ind-x", to.x + "px"); bar.style.setProperty("--ind-w", to.w + "px"); return; }
    bar.style.transition = "none"; bar.classList.add("no-ind-anim");
    bar.style.setProperty("--ind-x", from.x + "px"); bar.style.setProperty("--ind-w", from.w + "px");
    void bar.offsetWidth; bar.classList.remove("no-ind-anim");
    bar.style.setProperty("--ind-x", to.x + "px"); bar.style.setProperty("--ind-w", to.w + "px");
  });
}

/* 03 Number counter: a stat animates only when it differs from the value the person last saw (remembered across visits); unchanged numbers just appear. */
const STATS_KEY = "nox.stats.seen.v1";
const numMemory = new Map((() => { try { return Object.entries(JSON.parse(localStorage.getItem(STATS_KEY)) || {}); } catch { return []; } })()), counted = new WeakSet();
/** Remembers the latest values so the next visit can tell what changed. */
function rememberStats() { try { localStorage.setItem(STATS_KEY, JSON.stringify(Object.fromEntries([...numMemory].slice(-200)))); } catch { /* storage unavailable */ } }
function counters() {
  document.querySelectorAll(".insights-stat strong,.workspace-project-count,.chat-details-stats strong,.summary-strip strong,.project-workspace-panel strong").forEach(el => {
    if (counted.has(el)) return;
    const node = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.textContent)); if (!node) return;
    const m = node.textContent.match(/[\d,]+(?:\.\d+)?/); if (!m) return;
    counted.add(el);
    const value = parseFloat(m[0].replace(/,/g, "")), key = el.className + "|" + (el.closest("article,section")?.querySelector("h2,h3")?.textContent || "") + "|" + (el.previousElementSibling?.textContent || el.nextElementSibling?.textContent || "");
    const last = numMemory.get(key), from = last !== undefined && last !== value ? last : value;
    numMemory.delete(key); numMemory.set(key, value); rememberStats();
    if (reduce.matches || from === value || value === 0) return;
    const before = node.textContent.slice(0, m.index), after = node.textContent.slice(m.index + m[0].length), t0 = performance.now(), dur = 900, decimals = (m[0].split(".")[1] || "").length;
    if (node.__countFrame) cancelAnimationFrame(node.__countFrame);
    const step = now => { const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3), v = from + (value - from) * e; node.textContent = before + (decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString()) + after; if (p < 1) node.__countFrame = requestAnimationFrame(step); };
    node.textContent = before + (decimals ? from.toFixed(decimals) : Math.round(from).toLocaleString()) + after; requestAnimationFrame(step);
  });
}

/* 09 Page change: a quick fade only (the navigation highlight does the moving); interruptible, never blocks input. */
function slide() {
  const now = page();
  if (now !== lastPage && !reduce.matches && main) {
    let from = 0;
    if (main.getAnimations().length) from = parseFloat(getComputedStyle(main).opacity) || 0;
    main.getAnimations().forEach(x => x.cancel());
    main.animate([{ opacity: from }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
  }
  lastPage = now;
}

/* 10 Navigation highlight: one pill glides between destinations (CSS transitions, so a second tap retargets instantly). */
function navPills() {
  document.querySelectorAll("#main-nav,#mobile-nav").forEach(nav => {
    const a = nav.querySelector('a[aria-current="page"]'); if (!a) return;
    const n = nav.getBoundingClientRect(), r = a.getBoundingClientRect(); if (!r.width) return;
    nav.classList.add("nav-pill");
    nav.style.setProperty("--pill-x", r.left - n.left + "px"); nav.style.setProperty("--pill-y", r.top - n.top + "px");
    nav.style.setProperty("--pill-w", r.width + "px"); nav.style.setProperty("--pill-h", r.height + "px");
    nav.style.setProperty("--pill-r", getComputedStyle(a).borderTopLeftRadius);
    if (!nav.classList.contains("nav-pill-ready")) requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.add("nav-pill-ready")));
  });
}

/* Picker: close the icon picker when clicking outside it. */
document.addEventListener("pointerdown", e => { document.querySelectorAll("details.project-icon-picker[open]").forEach(d => { if (!d.contains(e.target) && !d.parentElement.querySelector(".project-icon-options")?.contains(e.target)) d.removeAttribute("open"); }); }, true);

/* Plan cards slide in when the plans page first appears. */
let hadGrid = false;
const planPrices = new Map();
/** Counts a plan price up or down when the billing period changes. */
function planPriceCounters() {
  document.querySelectorAll(".plan-card").forEach(card => {
    const el = card.querySelector(".plan-price strong"); if (!el) return;
    const key = card.querySelector("h2")?.textContent || "", text = el.textContent, value = parseFloat(text.replace(/[^\d.]/g, ""));
    if (!isFinite(value) || el.dataset.priceShown === text) return;
    const known = planPrices.get(key), from = known ? known.cur : undefined, gen = (known?.gen || 0) + 1;
    el.dataset.priceShown = text; planPrices.set(key, { cur: value, gen, target: value });
    if (from === undefined || from === value || reduce.matches) return;
    const decimals = (text.split(".")[1] || "").length, t0 = performance.now(), dur = 300;
    const fmt = v => "$" + v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const step = now => {
      const rec = planPrices.get(key); if (!rec || rec.gen !== gen || !el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur), v = from + (value - from) * (1 - Math.pow(1 - p, 3));
      rec.cur = v; el.dataset.priceShown = el.textContent = p < 1 ? fmt(v) : text; if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = fmt(from); el.dataset.priceShown = el.textContent; requestAnimationFrame(step);
  });
}
function plans() {
  const grid = document.querySelector(".plan-grid"), has = !!grid;
  if (has && !hadGrid && !reduce.matches) [...grid.children].forEach((card, i) => card.animate([{ opacity: 0, transform: "translateY(36px)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: i * 90, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
  hadGrid = has; planPriceCounters();
}

let queued = false;
new MutationObserver(() => {
  if (queued) return; queued = true;
  requestAnimationFrame(() => { queued = false; slide(); tabs(); navPills(); counters(); plans(); });
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected", "aria-current", "aria-pressed"] });
addEventListener("hashchange", () => { requestAnimationFrame(() => { slide(); }); });
addEventListener("resize", () => { tabMemory.clear(); tabs(); navPills(); });
tabs(); navPills(); counters();

/* Footer "Back to top" scrolls instead of changing the route. */
document.addEventListener("click", (event) => {
  const link = event.target.closest?.("[data-footer-top]");
  if (!link) return;
  event.preventDefault();
  scrollTo({ top: 0, behavior: reduce.matches ? "auto" : "smooth" });
  document.querySelector("#main")?.focus({ preventScroll: true });
});
