// Framework-free contenteditable behaviour for documents, ported from dist/features/documents.js.
// React owns the chrome (toolbar, dialogs); this owns Range edits, history and debounced saving.
import { compressImage } from "./image-compress.js";
import { sanitizeDocumentHtml, plainDocumentHtml, documentLink, DOCUMENT_HTML_LIMIT, DOCUMENT_TEXT_LIMIT } from "../../../../dist/features/documents-sanitize.js";
import { DOC_FONT_IDS } from "../../../../dist/features/document-fonts.js";

/** Point sizes the editor offers and keeps. */
export const SIZES = Array.from({ length: 71 }, (_, i) => String(i + 5));
const BLOCKS = "p,h1,h2,h3,blockquote,li,pre";

/**
 * @param {object} o
 * @param {HTMLElement} o.editor Contenteditable body.
 * @param {(data:{html:string, body:string})=>boolean} o.save Persists; false means failure. May throw a friendly Error.
 * @param {(message:string)=>void} o.onStatus Announces messages.
 * @param {(state:object)=>void} o.onState Receives toolbar state after each change.
 * @param {(saved:"saving"|"saved"|"error")=>void} o.onSaveState
 */
/** "rgb(1, 2, 3)" as the #rrggbb the colour picker reads. */
const toHex = (value) => { const n = value.match(/\d+/g); return value.startsWith("#") ? value.toLowerCase() : n ? `#${n.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, "0")).join("")}` : ""; };

export function createEditorCore({ editor, save, onStatus, onState, onSaveState, onChange = () => {} }) {
  let range = null, dirty = false, edited = false, timer, history = [{ html: editor.innerHTML, text: editor.innerText }], index = 0;
  const typing = new Map();

  const selectionRange = () => {
    const s = window.getSelection();
    if (s.rangeCount && editor.contains(s.getRangeAt(0).commonAncestorContainer)) return s.getRangeAt(0);
    if (range && editor.contains(range.commonAncestorContainer)) return range.cloneRange();
    const r = document.createRange(); r.selectNodeContents(editor); r.collapse(false); return r;
  };
  const selectRange = (next) => { editor.focus({ preventScroll: true }); const s = window.getSelection(); s.removeAllRanges(); s.addRange(next); range = next.cloneRange(); };
  const parentOf = (r) => (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);

  function selectionFormatted(selected, selector) {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT); let node, found = false;
    while ((node = walker.nextNode())) {
      if (!selected.intersectsNode(node)) continue;
      const start = node === selected.startContainer ? selected.startOffset : 0, end = node === selected.endContainer ? selected.endOffset : node.length;
      if (!node.textContent.slice(start, end).trim()) continue;
      found = true; const f = node.parentElement.closest(selector);
      if (!f || !editor.contains(f)) return false;
    }
    return found;
  }

  function emitState() {
    const selected = selectionRange(), parent = parentOf(selected) || editor, text = editor.innerText.trim();
    const pressed = {};
    for (const [action, tag] of [["bold", "strong,b"], ["italic", "em,i"], ["underline", "u"], ["strike", "s"]]) {
      const f = parent.closest(tag);
      pressed[action] = !!(selected.collapsed ? typing.has(action) || (f && editor.contains(f)) : selectionFormatted(selected, tag));
    }
    let font = null, size = null, el = parent;
    while (el && editor.contains(el)) {
      for (const name of el.classList) { if (!font && /^doc-font-[a-z]+$/.test(name)) font = name.slice(9); if (!size && /^doc-size-\d+$/.test(name)) size = name.slice(9); }
      el = el.parentElement;
    }
    const coloured = (name) => { for (let e = parent; e && e !== editor && editor.contains(e); e = e.parentElement) if (e.style[name]) return toHex(e.style[name]); return ""; };
    const p = parent.closest("p,h1,h2,h3,blockquote,pre"), block = p && editor.contains(p) ? p.tagName.toLowerCase() : "p";
    const words = text ? text.split(/\s+/u).length : 0;
    onState({
      pressed, block, color: coloured("color"), highlight: coloured("backgroundColor"), line: /doc-line-(\d+)/.exec(parent.closest(BLOCKS)?.className || "")?.[1] || "", font: typing.get("doc-font-")?.className.slice(9) || font || "sans", size: typing.get("doc-size-")?.className.slice(9) || size || ({ h1: "24", h2: "18", h3: "14" }[block]) || "12",
      canUndo: index > 0, canRedo: index < history.length - 1, words, chars: Array.from(text).length, empty: !text && !editor.querySelector("img"),
      headings: [...editor.querySelectorAll("h1,h2,h3")].map((h) => ({ tag: h.tagName.toLowerCase(), text: h.textContent || "Untitled heading" })),
    });
    onChange();
  }

  function saveNow(notify = false) {
    clearTimeout(timer);
    if (!dirty && !edited) { if (notify) onStatus("Document is already saved."); return true; }
    const text = editor.innerText.replace(/\r/g, "");
    let ok = false;
    try {
      if (text.length > DOCUMENT_TEXT_LIMIT) throw new RangeError("This document exceeds the supported 8 MB text capacity.");
      ok = save({ html: sanitizeDocumentHtml(editor.innerHTML), body: text }) !== false;
    } catch (error) { dirty = true; onSaveState("error"); onStatus(error.message); return false; }
    dirty = !ok; onSaveState(ok ? "saved" : "error");
    if (notify || !ok) onStatus(ok ? "Document saved." : "Document could not be saved. Browser storage may be full.");
    return ok;
  }

  function changed() {
    edited = true;
    const html = editor.innerHTML;
    if (history[index].html !== html) {
      history = history.slice(0, index + 1); history.push({ html, text: editor.innerText });
      while (history.length > 1 && (history.length > 30 || history.reduce((t, i) => t + i.html.length, 0) > 4_000_000)) history.shift();
      index = history.length - 1;
    }
    dirty = true; onSaveState("saving"); clearTimeout(timer); timer = setTimeout(() => saveNow(), 250); emitState();
  }

  function restoreHistory(direction) {
    const next = index + direction; if (next < 0 || next >= history.length) return;
    index = next;
    try { editor.innerHTML = sanitizeDocumentHtml(history[next].html); } catch { editor.innerHTML = plainDocumentHtml(history[next].text); }
    typing.clear(); dirty = true; edited = true; emitState(); saveNow();
    // Leave the caret at the end of the restored text; replacing the markup would otherwise drop it at the top.
    const end = document.createRange(), last = editor.lastElementChild;
    end.selectNodeContents(last?.matches("p,h1,h2,h3,blockquote") ? last : editor); end.collapse(false); selectRange(end);
  }

  function mergeInlineRuns(parent) {
    if (!parent || !editor.contains(parent)) return;
    const inlineTags = new Set(["SPAN", "STRONG", "B", "EM", "I", "U", "S", "A"]);
    let node = parent.firstChild;
    while (node) {
      const next = node.nextSibling;
      if (node.nodeType === 1 && next?.nodeType === 1 && inlineTags.has(node.tagName) && node.tagName === next.tagName && node.className === next.className && node.getAttribute("style") === next.getAttribute("style") && node.getAttribute("href") === next.getAttribute("href")) {
        while (next.firstChild) node.append(next.firstChild);
        next.remove(); mergeInlineRuns(node); continue;
      }
      node = next;
    }
    parent.normalize();
  }

  function insert(node) {
    const selected = selectionRange(); selected.deleteContents();
    const last = node.nodeType === 11 ? node.lastChild : node;
    selected.insertNode(node);
    if (last) { selected.setStartAfter(last); selected.collapse(true); }
    if (last?.nodeType === 1) mergeInlineRuns(last.parentElement);
    selectRange(selected); changed();
  }

  function inline(key, tag, className = "") {
    const selected = selectionRange();
    if (selected.collapsed) {
      if (typing.get(key)?.tag === tag && typing.get(key)?.className === className) typing.delete(key); else typing.set(key, { tag, className });
      selectRange(selected); emitState(); return;
    }
    const container = selected.commonAncestorContainer, parent = container.nodeType === 1 ? container : container.parentElement;
    const selector = { strong: "strong,b", em: "em,i", u: "u" }[tag] || tag;
    if (selected.cloneContents().querySelector("p,h1,h2,h3,li,ul,ol,blockquote")) return inlineAcross(selected, selector, tag, className);
    const existing = parent.closest(selector);
    const mark = () => [document.createTextNode(""), document.createTextNode("")];
    if (!className && existing && editor.contains(existing)) {
      const first = document.createRange(); first.selectNodeContents(existing); first.setEnd(selected.startContainer, selected.startOffset);
      const last = document.createRange(); last.selectNodeContents(existing); last.setStart(selected.endContainer, selected.endOffset);
      const before = first.cloneContents(), middle = selected.cloneContents(), after = last.cloneContents(), fragment = document.createDocumentFragment();
      if (before.textContent) { const p = existing.cloneNode(false); p.append(before); fragment.append(p); }
      const [start, end] = mark(); fragment.append(start, middle, end);
      if (after.textContent) { const s = existing.cloneNode(false); s.append(after); fragment.append(s); }
      existing.replaceWith(fragment); const next = document.createRange(); next.setStartAfter(start); next.setEndBefore(end); selectRange(next); start.remove(); end.remove(); changed(); return;
    }
    if (!className && selectionFormatted(selected, selector)) {
      const contents = selected.extractContents();
      for (const f of [...contents.querySelectorAll(selector)]) f.replaceWith(...f.childNodes);
      const [start, end] = mark(), fragment = document.createDocumentFragment(); fragment.append(start, contents, end); selected.insertNode(fragment);
      const next = document.createRange(); next.setStartAfter(start); next.setEndBefore(end); selectRange(next); start.remove(); end.remove(); changed(); return;
    }
    const element = document.createElement(tag); if (className) element.className = className;
    element.append(selected.extractContents()); selected.insertNode(element); selected.selectNodeContents(element); selectRange(selected); changed();
  }

  /** A new font or size replaces the old one on the selected text instead of wrapping round it again. */
  function restyle(prefix, className) {
    const selected = selectionRange(), node = selected.commonAncestorContainer, parent = node.nodeType === 1 ? node : node.parentElement;
    const holder = parent.closest(`span[class^="${prefix}"]`);
    if (holder && editor.contains(holder) && holder.textContent === selected.toString()) {
      holder.className = className;
      for (const inner of holder.querySelectorAll(`span[class^="${prefix}"]`)) inner.replaceWith(...inner.childNodes);
      const all = document.createRange(); all.selectNodeContents(holder); selectRange(all); changed(); return;
    }
    // Choosing from a menu sets the choice for what is typed next; choosing it again must not switch it off.
    if (selected.collapsed) typing.delete(prefix);
    inline(prefix, "span", className);
    const made = parentOf(selectionRange())?.closest(`span.${className}`);
    if (made) for (const inner of made.querySelectorAll(`span[class^="${prefix}"]`)) inner.replaceWith(...inner.childNodes);
    changed();
  }
  function blocks() {
    const selected = selectionRange();
    let result = [...editor.querySelectorAll(BLOCKS)].filter((e) => selected.intersectsNode(e) && !e.querySelector("p,h1,h2,h3,li"));
    if (selected.collapsed) { const p = parentOf(selected)?.closest(BLOCKS); result = p && editor.contains(p) ? [p] : []; }
    if (!result.length) { const p = document.createElement("p"); while (editor.firstChild) p.append(editor.firstChild); editor.append(p); result = [p]; }
    return result;
  }
  /** Code is one block of plain text, so several paragraphs join into it and split out of it line by line. */
  function codeBlock(tag, chosen) {
    let first;
    if (tag === "pre") {
      first = document.createElement("pre"); first.className = "doc-code";
      first.textContent = chosen.map((b) => (b.tagName === "PRE" ? b.textContent : b.innerText).replace(/\n$/, "")).join("\n");
      const top = chosen[0].closest("ul,ol") || chosen[0]; top.before(first);
      for (const b of chosen) { const list = b.parentElement; b.remove(); if (list?.matches("ul,ol") && !list.children.length) list.remove(); }
      if (!first.nextElementSibling) { const p = document.createElement("p"); p.append(document.createElement("br")); first.after(p); }
    } else {
      for (const b of chosen) {
        const made = b.textContent.replace(/\n$/, "").split("\n").map((line) => { const r = document.createElement(tag); r.append(line || document.createElement("br")); return r; });
        first ||= made[0]; b.replaceWith(...made);
      }
    }
    range = null; changed();
    const caret = document.createRange(); caret.selectNodeContents(first); caret.collapse(false); selectRange(caret);
  }
  function paragraph(tag) {
    const chosen = blocks();
    if (tag === "pre" || chosen.some((b) => b.tagName === "PRE")) return codeBlock(tag, chosen);
    for (const b of chosen) { const r = document.createElement(tag); r.className = b.className; while (b.firstChild) r.append(b.firstChild); b.replaceWith(r); }
    range = null; changed(); selectRange(selectionRange());
  }
  function align(a) { for (const b of blocks()) { b.classList.remove("doc-align-left", "doc-align-center", "doc-align-right", "doc-align-justify"); b.classList.add(`doc-align-${a}`); } changed(); selectRange(selectionRange()); }
  function list(tag) {
    const selected = blocks(), existing = selected[0].closest("ul,ol");
    if (existing && editor.contains(existing)) {
      if (existing.tagName.toLowerCase() === tag) { const f = document.createDocumentFragment(); for (const item of [...existing.children]) { const p = document.createElement("p"); while (item.firstChild) p.append(item.firstChild); f.append(p); } existing.replaceWith(f); }
      else { const r = document.createElement(tag); while (existing.firstChild) r.append(existing.firstChild); existing.replaceWith(r); }
    } else {
      const c = document.createElement(tag); selected[0].before(c);
      for (const b of selected) { const li = document.createElement("li"); while (b.firstChild) li.append(b.firstChild); c.append(li); b.remove(); }
    }
    range = null; changed(); selectRange(selectionRange());
  }

  function indent(step) {
    for (const b of blocks()) {
      const now = Number(/doc-indent-(\d)/.exec(b.className)?.[1] || 0), next = Math.max(0, Math.min(4, now + step));
      if (now) b.classList.remove(`doc-indent-${now}`);
      if (next) b.classList.add(`doc-indent-${next}`);
    }
    changed(); selectRange(selectionRange());
  }
  function spacing(value) {
    for (const b of blocks()) { b.classList.remove("doc-line-100", "doc-line-115", "doc-line-150", "doc-line-200"); if (value) b.classList.add(`doc-line-${value}`); }
    changed(); selectRange(selectionRange());
  }
  /** Text ("foreColor") or highlight ("hiliteColor") colour; null goes back to the default. The browser splits the spans. */
  function paint(command, value) {
    selectRange(selectionRange());
    editor.removeEventListener("input", changed); // one undo step, taken after the default-colour marker is removed
    try {
      document.execCommand("styleWithCSS", false, true);
      document.execCommand(command, false, value ?? (command === "foreColor" ? "#010203" : "transparent"));
      for (const e of editor.querySelectorAll("[style]")) if (e.style.color === "rgb(1, 2, 3)") e.style.color = "";
    } finally { editor.addEventListener("input", changed); }
    range = window.getSelection().rangeCount ? window.getSelection().getRangeAt(0).cloneRange() : null;
    changed();
  }

  /** Splits the text nodes at the ends of a selection and returns the ones inside it. */
  function selectedTexts(selected) {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT), texts = [], picked = [];
    for (let node; (node = walker.nextNode());) if (selected.intersectsNode(node)) texts.push(node);
    const { startContainer, startOffset, endContainer, endOffset } = selected;
    for (let node of texts) {
      const from = node === startContainer ? startOffset : 0, to = node === endContainer ? endOffset : node.length;
      if (from >= to || node.parentElement.matches("ul,ol")) continue;
      if (to < node.length) node.splitText(to);
      if (from) node = node.splitText(from);
      picked.push(node);
    }
    return picked;
  }

  /** Takes `node` out of `wrapper`, leaving what was before and after it still wrapped. Never crosses a paragraph. */
  function unwrap(node, wrapper) {
    for (let child = node; ;) {
      const parent = child.parentElement, before = parent.cloneNode(false), after = parent.cloneNode(false);
      while (child.previousSibling) before.prepend(child.previousSibling);
      while (child.nextSibling) after.append(child.nextSibling);
      if (before.textContent) parent.before(before);
      if (after.textContent) parent.after(after);
      if (parent === wrapper) break;
      child = parent;
    }
    wrapper.replaceWith(...wrapper.childNodes);
  }

  function reselect(picked) {
    if (!picked.length) return;
    const next = document.createRange(); next.setStart(picked[0], 0); next.setEnd(picked.at(-1), picked.at(-1).length); selectRange(next); changed();
  }

  /** Takes bold, colour, font and the like off the selected text only; links and paragraph styles stay. */
  function unformat() {
    typing.clear();
    const selected = selectionRange();
    if (selected.collapsed) return emitState();
    const picked = selectedTexts(selected);
    for (const node of picked) while (node.parentElement !== editor && node.parentElement.matches("strong,b,em,i,u,s,span,font")) unwrap(node, node.parentElement);
    reselect(picked);
  }

  /** A style over several paragraphs goes on the text inside each one, never round the paragraphs themselves. */
  function inlineAcross(selected, selector, tag, className) {
    const picked = selectedTexts(selected), within = (node) => { const f = node.parentElement.closest(selector); return f && f !== editor && editor.contains(f) ? f : null; };
    if (!className && picked.every(within)) { for (const node of picked) for (let f; (f = within(node));) unwrap(node, f); }
    else for (const node of picked) {
      if (!className && within(node)) continue;
      const element = document.createElement(tag); if (className) element.className = className;
      node.replaceWith(element); element.append(node);
    }
    reselect(picked);
  }

  /** Shrinks pictures on this device, then puts each one where the caret is. */
  async function addImages(files) {
    for (const file of files) {
      try {
        onStatus("Compressing the image…");
        const image = document.createElement("img"); image.src = await compressImage(file); image.alt = file.name?.slice(0, 200) || "Image";
        insert(image); onStatus("");
      } catch (error) { onStatus(error.message); }
    }
  }
  function insertLink(url, text) {
    const href = documentLink(url);
    if (!href || !text) return false;
    const a = document.createElement("a"); a.href = href; a.rel = "noopener noreferrer"; a.textContent = text; insert(a); return true;
  }

  function command(action, value) {
    if (action === "undo") restoreHistory(-1);
    else if (action === "redo") restoreHistory(1);
    else if (["bold", "italic", "underline", "strike", "color", "highlight", "font", "size", "bullets", "numbers"].includes(action) && parentOf(selectionRange())?.closest("pre")) onStatus("Code blocks stay plain text.");
    else if (action === "bold") inline(action, "strong");
    else if (action === "italic") inline(action, "em");
    else if (action === "underline") inline(action, "u");
    else if (action === "strike") inline(action, "s");
    else if (action === "color" || action === "highlight") paint(action === "color" ? "foreColor" : "hiliteColor", value);
    else if (action === "indent" || action === "outdent") indent(action === "indent" ? 1 : -1);
    else if (action === "line") spacing(["100", "115", "150", "200"].includes(value) ? value : "");
    else if (action.startsWith("align-")) align(action.slice(6));
    else if (action === "bullets" || action === "numbers") list(action === "bullets" ? "ul" : "ol");
    else if (action === "block" && ["p", "h1", "h2", "h3", "blockquote", "pre"].includes(value)) paragraph(value);
    else if (action === "font" && DOC_FONT_IDS.includes(value)) restyle("doc-font-", `doc-font-${value}`);
    else if (action === "size" && SIZES.includes(value)) restyle("doc-size-", `doc-size-${value}`);
    else if (action === "clear") unformat();
    else if (action === "select-all") { const all = document.createRange(); all.selectNodeContents(editor); selectRange(all); }
    else if (action === "save") saveNow(true);
  }

  const onBeforeInput = (e) => {
    if (e.inputType === "insertText" && editor.innerText.length - selectionRange().toString().length + (e.data?.length || 0) > DOCUMENT_TEXT_LIMIT) { e.preventDefault(); onStatus("This document supports up to 8 MB of text. Shorten it first."); return; }
    if (e.inputType === "insertText" && e.data && typing.size) {
      e.preventDefault(); let node = document.createTextNode(e.data);
      for (const { tag, className } of typing.values()) { const p = document.createElement(tag); if (className) p.className = className; p.append(node); node = p; }
      insert(node);
    }
  };
  /** The code block the caret is in, if any. */
  const inCode = () => { const pre = parentOf(selectionRange())?.closest("pre"); return pre && editor.contains(pre) ? pre : null; };
  const onPaste = (e) => {
    e.preventDefault();
    const pictures = [...(e.clipboardData.files || [])].filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (pictures.length && !inCode()) { void addImages(pictures); return; }
    const plain = e.clipboardData.getData("text/plain").replace(/\r/g, "");
    if (plain.length > DOCUMENT_TEXT_LIMIT - editor.innerText.length + selectionRange().toString().length) { onStatus("That paste exceeds the 8 MB text limit. Nothing was inserted."); return; }
    if (inCode()) return insert(document.createTextNode(plain));
    try { insert(document.createRange().createContextualFragment(sanitizeDocumentHtml(e.clipboardData.getData("text/html") || plainDocumentHtml(plain)))); } catch (error) { onStatus(error.message); }
  };
  const onDrop = (e) => { e.preventDefault(); const files = [...(e.dataTransfer.files || [])]; if (files.length) { void addImages(files); return; } const t = e.dataTransfer.getData("text/plain"); if (t && t.length <= DOCUMENT_TEXT_LIMIT - editor.innerText.length) insert(document.createTextNode(t)); };
  const onKey = (e) => {
    const pre = e.key === "Enter" && !e.ctrlKey && !e.metaKey ? inCode() : null;
    if (pre) {
      e.preventDefault();
      const at = selectionRange(), rest = document.createRange(); rest.selectNodeContents(pre); rest.setStart(at.endContainer, at.endOffset);
      const atEnd = !rest.toString().replace(/\n/g, "");
      // Enter on an empty last line leaves the block.
      if (atEnd && at.collapsed && /\n\n$/.test(pre.textContent)) {
        pre.textContent = pre.textContent.replace(/\n+$/, "");
        const p = document.createElement("p"); p.append(document.createElement("br")); pre.after(p);
        const caret = document.createRange(); caret.setStart(p, 0); caret.collapse(true); selectRange(caret); changed(); return;
      }
      // A final newline only shows once something follows it.
      insert(document.createTextNode(atEnd && !pre.textContent.endsWith("\n") ? "\n\n" : "\n"));
      if (atEnd) { const caret = document.createRange(); caret.selectNodeContents(pre); caret.collapse(false); const last = pre.lastChild; if (last?.nodeType === 3 && last.textContent.endsWith("\n\n")) caret.setStart(last, last.length - 1), caret.collapse(true); selectRange(caret); }
      return;
    }
    if (!(e.ctrlKey || e.metaKey)) return;
    const action = { b: "bold", i: "italic", u: "underline", s: "save", z: e.shiftKey ? "redo" : "undo", y: "redo" }[e.key.toLowerCase()];
    if (action) { e.preventDefault(); command(action); }
  };
  const onSelection = () => { const s = window.getSelection(); if (s.rangeCount && editor.contains(s.getRangeAt(0).commonAncestorContainer)) { range = s.getRangeAt(0).cloneRange(); emitState(); } };
  const onUnload = (e) => { if (dirty && !saveNow()) { e.preventDefault(); e.returnValue = ""; } };

  editor.addEventListener("input", changed); editor.addEventListener("beforeinput", onBeforeInput); editor.addEventListener("paste", onPaste);
  editor.addEventListener("drop", onDrop); editor.addEventListener("keydown", onKey);
  document.addEventListener("selectionchange", onSelection); window.addEventListener("beforeunload", onUnload);
  emitState();

  return {
    command, paragraph, changed, insertLink, saveNow, addImages,
    /** Swaps in other sanitized markup as one undoable edit, and saves it. */
    replace(html) { saveNow(); editor.innerHTML = sanitizeDocumentHtml(html); range = null; typing.clear(); changed(); return saveNow(); },
    /** Applies a remote or other-tab update without dirtying local state or triggering an echo save. */
    applyExternal(html) {
      if (dirty) return false;
      let safe;
      try { safe = sanitizeDocumentHtml(html); } catch { return false; }
      if (editor.innerHTML === safe) return true;
      editor.innerHTML = safe;
      range = null;
      typing.clear();
      history = [{ html: editor.innerHTML, text: editor.innerText }];
      index = 0;
      emitState();
      return true;
    }, selectionRange, selectRange, emitState,
    destroy() {
      if (dirty) saveNow(); clearTimeout(timer);
      editor.removeEventListener("input", changed); editor.removeEventListener("beforeinput", onBeforeInput); editor.removeEventListener("paste", onPaste);
      editor.removeEventListener("drop", onDrop); editor.removeEventListener("keydown", onKey);
      document.removeEventListener("selectionchange", onSelection); window.removeEventListener("beforeunload", onUnload);
    },
  };
}
export { DOCUMENT_HTML_LIMIT };
