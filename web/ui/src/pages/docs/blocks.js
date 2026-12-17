import "./blocks.css";

// Line icons in the toolbar's weight, on a 16px grid.
const ICONS = {
  p: "M3 4h10M3 8h10M3 12h6", h1: "M3 3.5h10M8 3.5v9", h2: "M2.5 4v8M7.5 4v8M2.5 8h5M11 6.5l2-1.5v7", h3: "M2.5 4v8M7.5 4v8M2.5 8h5M10.5 6c.4-1.4 3-1.3 3 .4 0 1.200-3 3.100-3 5.100h3.200",
  todo: "M3 3h10v10H3zM5.5 8l2 2 3.5-4", bullets: "M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01", numbers: "M7 4h7M7 8h7M7 12h7M2 3.200l1-.7v3M2 10.500h2L2 13.500h2",
  quote: "M3 3v10M6.500 5.500H13M6.500 10.500h4", callout: "M8 2.500a5.500 5.500 0 100 11 5.500 5.500 0 000-11zM8 7.500v3M8 5.200h.01", divider: "M2 8h12", code: "M6 4.500L2.500 8 6 11.500M10 4.500L13.500 8 10 11.500",
  image: "M2 3h12v10H2zM4.500 11l3-3 2 2 1.500-1.500 2 2.500M10.500 6h.01", page: "M4 2h5l3 3v9H4zM9 2v3h3M8 8v4M6 10h4",
  copy: "M5.500 5.500h8v8h-8zM10.500 3H3v7.500", trash: "M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.6 8.500h5.800l.6-8.500", grip: "M6 4h.01M6 8h.01M6 12h.01M10 4h.01M10 8h.01M10 12h.01",
};
const drawing = (name) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="${name === "grip" ? 2 : 1.5}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

/** Every block that can be picked from the menu: id, name, what else finds it, the typed shortcut and its badge. */
export const BLOCK_TYPES = [
  ["p", "Text", "paragraph plain body", ""], ["h1", "Title", "heading big", "#"], ["h2", "Heading 1", "section", "##"], ["h3", "Heading 2", "subheading", "###"],
  ["todo", "To-do list", "task checkbox check", "[]"], ["bullets", "Bulleted list", "unordered", "-"], ["numbers", "Numbered list", "ordered", "1."],
  ["quote", "Quote", "blockquote", '"'], ["callout", "Callout", "note info highlight", "!"], ["divider", "Divider", "line rule separator", "---"],
  ["code", "Code", "snippet mermaid", "```"], ["image", "Image", "picture photo upload", ""], ["page", "New page", "document subpage link", ""],
].map(([id, name, words, hint]) => ({ id, name, words, hint }));

const SHORTCUTS = { "#": "h1", "##": "h2", "###": "h3", "-": "bullets", "*": "bullets", "1.": "numbers", "[]": "todo", '"': "quote", "!": "callout", ">": "quote" };
/** The block a line typed as "marker + space" (or a whole-line marker) turns into, or "". */
export function shortcutFor(text) {
  const line = text.replace(/ /g, " ");
  if (line === "---") return "divider";
  if (line === "```") return "code";
  return line.endsWith(" ") ? SHORTCUTS[line.slice(0, -1)] || "" : "";
}
export const matchBlocks = (query) => BLOCK_TYPES.filter((t) => `${t.name} ${t.words}`.toLowerCase().includes(query.trim().toLowerCase()));

const BLOCK = "li,p,h1,h2,h3,blockquote,pre,div";

/** The "/" menu, typed shortcuts, to-do boxes and the drag handle, laid over the editor without changing how it saves. */
export function attachBlocks({ editor, core, pickImage, newPage }) {
  const make = (tag, className, label) => { const node = document.createElement(tag); node.className = className; if (label) { node.type = "button"; node.setAttribute("aria-label", label); node.title = label; } document.body.append(node); return node; };
  const menu = make("div", "nb-menu"), handle = make("button", "nb-handle", "Drag to move, or click for block options"), marker = make("div", "nb-drop");
  handle.innerHTML = drawing("grip");
  menu.setAttribute("role", "menu");
  menu.hidden = handle.hidden = marker.hidden = true;
  document.execCommand?.("defaultParagraphSeparator", false, "p"); // Enter starts a paragraph, so shortcuts work on it
  let items = [], at = 0, slash = null, hovered = null, drag = null, hideTimer;

  const blockAt = (node) => { const el = (node?.nodeType === 3 ? node.parentElement : node)?.closest(BLOCK); return el && el !== editor && editor.contains(el) ? el : null; };
  const current = () => blockAt(core.selectionRange().startContainer);
  const caretIn = (node) => { const r = document.createRange(); r.selectNodeContents(node); r.collapse(!node.textContent); core.selectRange(r); };
  const emptyLine = () => { const p = document.createElement("p"); p.append(document.createElement("br")); return p; };
  const blank = (node) => { if (!node.textContent && !node.querySelector("br,img")) node.append(document.createElement("br")); };
  const element = (tag, from, className = "") => { const node = document.createElement(tag); if (className) node.className = className; node.append(...from.childNodes); return node; };

  /** Takes one line out of its list as a paragraph; the lines after it stay a list of their own. */
  function lift(item) {
    const list = item.parentElement, line = element("p", item), rest = list.cloneNode(false);
    while (item.nextSibling) rest.append(item.nextSibling);
    list.after(line);
    if (rest.firstChild) line.after(rest);
    item.remove();
    if (!list.firstElementChild) list.remove();
    return line;
  }

  function turn(block, type) {
    if (!block?.isConnected) return;
    if (!block.firstChild) block.append(document.createElement("br"));
    caretIn(block);
    if (type === "image") return pickImage();
    if (type === "page") { const link = newPage(); if (link) core.insertLink(link.url, link.title); return; }
    if (type === "divider") {
      const rule = emptyLine(); rule.className = "doc-divider"; rule.setAttribute("contenteditable", "false");
      let top = block; while (top.parentElement !== editor) top = top.parentElement;
      const next = emptyLine();
      if (!top.textContent && !top.querySelector("img")) top.replaceWith(rule, next); else top.after(rule, next);
      caretIn(next); return core.changed();
    }
    const line = block.tagName === "LI" ? lift(block) : block;
    line.classList.remove("doc-callout", "doc-done", "doc-code");
    let made;
    if (["bullets", "numbers", "todo"].includes(type)) {
      const tag = type === "numbers" ? "ol" : "ul", kind = type === "todo" ? "doc-todo" : "";
      made = element("li", line, line.className);
      // Lines of the same kind next to each other are one list.
      let list = line.previousElementSibling;
      if (!(list?.tagName === tag.toUpperCase() && list.className === kind)) { list = document.createElement(tag); if (kind) list.className = kind; line.before(list); }
      list.append(made); line.remove();
    } else {
      if (type === "code") { made = document.createElement("pre"); made.className = "doc-code"; made.textContent = line.textContent; }
      else made = element(type === "quote" || type === "callout" ? "blockquote" : type, line, [line.className, type === "callout" ? "doc-callout" : ""].join(" ").trim());
      line.replaceWith(made);
      if (type === "code" && !made.nextElementSibling) made.after(emptyLine());
    }
    if (type !== "code") blank(made);
    caretIn(made);
    core.changed();
  }

  // ----- menu -----
  function open(entries, rect) {
    items = entries; at = 0; menu.textContent = "";
    for (const [i, entry] of entries.entries()) {
      const button = document.createElement("button"); button.type = "button"; button.setAttribute("role", "menuitem"); button.dataset.i = i; button.className = i ? "" : "active";
      const badge = document.createElement("i"); badge.innerHTML = drawing(entry.icon || entry.id);
      const name = document.createElement("span"); name.textContent = entry.name;
      const hint = document.createElement("small"); hint.textContent = entry.hint || "";
      button.append(badge, name, hint); menu.append(button);
    }
    menu.hidden = false;
    place(rect);
  }
  const place = (rect) => {
    menu.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 8 > innerHeight ? Math.max(8, rect.top - menu.offsetHeight - 6) : rect.bottom + 6}px`;
  };
  const close = () => { menu.hidden = true; slash = null; };
  const run = (i) => { const entry = items[i]; if (!entry) return; const typed = slash; close(); if (typed) { typed.deleteContents(); core.selectRange(typed); } entry.run(); };
  const highlight = () => [...menu.children].forEach((b, i) => { b.classList.toggle("active", i === at); if (i === at) b.scrollIntoView?.({ block: "nearest" }); });

  // ----- typing -----
  function onInput() {
    const range = core.selectionRange(), block = blockAt(range.startContainer);
    if (!block || !range.collapsed || block.tagName === "PRE") return close();
    if (block.tagName === "LI" && !block.textContent) block.classList.remove("doc-done"); // a new line starts unticked
    const before = document.createRange(); before.selectNodeContents(block); before.setEnd(range.startContainer, range.startOffset);
    const text = before.toString();
    const short = (block.tagName === "P" || block.tagName === "DIV") && !block.classList.contains("doc-divider") && text === block.textContent ? shortcutFor(text) : "";
    if (short) { close(); block.textContent = ""; block.append(document.createElement("br")); return turn(block, short); }
    const found = /(?:^|\s)\/([\w -]{0,20})$/.exec(text.replace(/ /g, " "));
    const matches = found ? matchBlocks(found[1]) : [];
    if (!matches.length) return close();
    const node = range.startContainer, start = range.startOffset - found[1].length - 1;
    if (node.nodeType !== 3 || start < 0) return close();
    const typed = document.createRange(); typed.setStart(node, start); typed.setEnd(node, range.startOffset);
    open(matches.map((t) => ({ ...t, run: () => turn(current() || block, t.id) })), typed.getBoundingClientRect());
    slash = typed;
  }
  function onKey(e) {
    if (menu.hidden) {
      // Enter at the end of a quote or callout carries on in plain text below it.
      const quote = e.key === "Enter" && !e.shiftKey && current();
      if (!quote || quote.tagName !== "BLOCKQUOTE") return;
      const rest = document.createRange(); rest.selectNodeContents(quote); rest.setStart(core.selectionRange().endContainer, core.selectionRange().endOffset);
      if (rest.toString()) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!quote.textContent) return turn(quote, "p");
      const next = emptyLine(); quote.after(next); caretIn(next); return core.changed();
    }
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { at = (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; highlight(); }
    else if (e.key === "Enter" || e.key === "Tab") run(at);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  // A link to another of your documents opens it in place.
  function onClick(e) {
    const link = e.target.closest?.("a[href]");
    if (!link || link.origin !== location.origin || !link.pathname.startsWith("/note/")) return;
    e.preventDefault(); history.pushState({}, "", link.pathname); dispatchEvent(new PopStateEvent("popstate"));
  }
  // A to-do is ticked by its box, which sits in the line's left padding.
  function onDown(e) {
    const item = e.target.closest?.("ul.doc-todo > li");
    if (!item || e.clientX > item.getBoundingClientRect().left + 24) return;
    e.preventDefault(); item.classList.toggle("doc-done"); core.changed();
  }

  // ----- the handle beside a block -----
  const topBlockAt = (y) => [...editor.children].find((child) => { const r = child.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
  function onHover(e) {
    if (drag) return;
    clearTimeout(hideTimer);
    const block = topBlockAt(e.clientY);
    if (!block || matchMedia("(hover: none)").matches) return;
    hovered = block; handle.hidden = false;
    const r = block.getBoundingClientRect();
    handle.style.left = `${editor.getBoundingClientRect().left - 30}px`;
    handle.style.top = `${r.top + Math.max(0, Math.min(r.height, 28) / 2 - 12)}px`;
  }
  const onLeave = () => { clearTimeout(hideTimer); hideTimer = setTimeout(() => { if (!drag && !handle.matches(":hover")) handle.hidden = true; }, 400); };
  const onScroll = (e) => { if (e.target === menu) return; handle.hidden = true; if (slash && !menu.hidden) place(slash.getBoundingClientRect()); else close(); };
  function options(block) {
    const line = block.matches(BLOCK) ? block : block.querySelector(BLOCK);
    open([
      ...BLOCK_TYPES.filter((t) => !["image", "page", "divider"].includes(t.id)).map((t) => ({ ...t, hint: "", run: () => turn(line, t.id) })),
      { icon: "copy", name: "Duplicate", run: () => { block.after(block.cloneNode(true)); core.changed(); } },
      { icon: "trash", name: "Delete", run: () => { block.remove(); if (!editor.firstElementChild) editor.append(emptyLine()); core.changed(); } },
    ], handle.getBoundingClientRect());
  }
  function onGrab(e) {
    if (e.button !== 0 || !hovered) return;
    e.preventDefault();
    drag = { block: hovered, y: e.clientY, moved: false, target: null, before: true };
    handle.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientY - drag.y) < 5) return;
    drag.moved = true; close();
    const over = topBlockAt(e.clientY);
    if (!over) return;
    const r = over.getBoundingClientRect();
    drag.target = over; drag.before = e.clientY < r.top + r.height / 2;
    marker.hidden = false;
    Object.assign(marker.style, { left: `${r.left}px`, width: `${r.width}px`, top: `${(drag.before ? r.top : r.bottom) - 1}px` });
  }
  function onDrop() {
    if (!drag) return;
    const { block, moved, target, before } = drag;
    drag = null; marker.hidden = true;
    if (!moved) return options(block);
    if (target && target !== block) { target[before ? "before" : "after"](block); core.changed(); }
    handle.hidden = true;
  }
  const outside = (e) => { if (!menu.contains(e.target) && e.target !== handle) close(); };

  menu.addEventListener("mousedown", (e) => e.preventDefault());
  // The shared highlight follows the pointer as well as the arrow keys.
  menu.addEventListener("pointermove", (e) => { const b = e.target.closest("button"); if (b && Number(b.dataset.i) !== at) { at = Number(b.dataset.i); highlight(); } });
  menu.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) run(Number(b.dataset.i)); });
  editor.addEventListener("input", onInput); editor.addEventListener("keydown", onKey, true); editor.addEventListener("mousedown", onDown); editor.addEventListener("click", onClick);
  editor.parentElement.addEventListener("mousemove", onHover); editor.parentElement.addEventListener("mouseleave", onLeave);
  handle.addEventListener("pointerdown", onGrab); handle.addEventListener("pointermove", onMove); handle.addEventListener("pointerup", onDrop); handle.addEventListener("pointercancel", onDrop);
  document.addEventListener("mousedown", outside); addEventListener("scroll", onScroll, true);
  return () => {
    clearTimeout(hideTimer); menu.remove(); handle.remove(); marker.remove();
    editor.removeEventListener("input", onInput); editor.removeEventListener("keydown", onKey, true); editor.removeEventListener("mousedown", onDown); editor.removeEventListener("click", onClick);
    editor.parentElement?.removeEventListener("mousemove", onHover); editor.parentElement?.removeEventListener("mouseleave", onLeave);
    document.removeEventListener("mousedown", outside); removeEventListener("scroll", onScroll, true);
  };
}
