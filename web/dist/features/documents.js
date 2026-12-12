import { DOC_FONT_IDS } from "./document-fonts.js";
import {noteFileActions} from "./notes/note-management-view.js";
import {breadcrumbs} from "./breadcrumbs.js";
import {syncLabel} from "./cloud/auth-view.js";
import { esc } from "../store.js";
import { icon } from "../icons.js";
import {documentToolbar,observeDocumentToolbar} from "./document-toolbar.js";
import {commentsPanel, bindNoteComments} from "./note-comments.js";
import {bindDocumentCommands} from "./document-commands.js";
import {mutationKey} from "./mutation-keys.js";
import {assertNoteCapacity} from "./plans.js";
import { sanitizeDocumentHtml, plainDocumentHtml, documentLink, DOCUMENT_HTML_LIMIT, DOCUMENT_TEXT_LIMIT } from "./documents-sanitize.js";
export { sanitizeDocumentHtml, plainDocumentHtml, documentLink } from "./documents-sanitize.js";

/** Renders a native, keyboard-operable editor menu. @param {string} label Menu name. @param {Array<Array<string>>} actions Command and label pairs. @returns {string} Menu markup. */
function menu(label, actions, extra="") {
  return `<details class="doc-menu"><summary>${label}</summary><div class="doc-menu-panel">${actions.map(([action, name]) => `<button type="button" data-doc-action="${action}">${name}</button>`).join("")}${extra}</div></details>`;
}

/**
 * Presents a full-window document editor with familiar menus, visible formatting tools and an actual page.
 * @param {object} state Browser-local NOX Archive workspace.
 * @param {string} key Note ID.
 * @returns {string} Document chrome and sanitized editable body.
 */
export function renderDocument(state, key) {
  const note = state.notes.find((item) => item.id === key);
  if (!note) return '<section class="empty-state"><h1>Document not found</h1><a href="#projects">Back to projects</a></section>';
  let body, recovery = "";
  try { body = note.html ? sanitizeDocumentHtml(note.html) : plainDocumentHtml(note.body); }
  catch { body = plainDocumentHtml(note.body); recovery = "This document's stored formatting exceeds the safe limit. The complete saved plain text is shown below; its original formatting has not been overwritten. Download the text or simplify formatting before saving."; }
  if (String(note.body ?? "").length > DOCUMENT_TEXT_LIMIT) recovery += " This legacy document exceeds 8 MB of text. All saved text is retained; shorten it before saving edits or download the full text.";
  return `<section class="docs-app" data-note="${esc(note.id)}">
    <header class="doc-header"><a class="doc-file-mark" href="${note.project?`#project/${encodeURIComponent(note.project)}/docs`:"#docs"}" aria-label="Back to documents">${icon("note")}</a>
      <div class="doc-identity">${breadcrumbs([{label:"Docs",href:"#docs"},...(note.project?[{label:state.projects.find(project=>project.id===note.project)?.name||"Project",href:`#project/${encodeURIComponent(note.project)}/docs`}]:[]),{label:note.project?"Note":"Personal document"}],"doc-breadcrumb")}<h1>${esc(note.author || "Your document")}</h1><div class="doc-menus">
      ${menu("File", [["save","Save note"],["download","Download text (.txt)"],["print","Print"],["about","About this editor"]],noteFileActions(note))}
      ${menu("Edit", [["undo","Undo"],["redo","Redo"],["select-all","Select all"],["shortcuts","Keyboard shortcuts"]])}
      ${menu("View", [["outline","Show / hide document outline"],["zoom-reset","Reset zoom"],["word-count","Word count"]],`<label class="doc-menu-setting">Zoom<select id="doc-zoom"><option value="75">75%</option><option value="100" selected>100%</option><option value="125">125%</option></select></label>`)}
      ${menu("Insert", [["link","Link"],["bullets","Bulleted list"],["numbers","Numbered list"]])}
      ${menu("Format", [["bold","Bold"],["italic","Italic"],["underline","Underline"],["clear","Clear formatting"]])}
      </div></div><div class="doc-header-actions"><span id="doc-save-status" data-account-sync-label role="status" aria-live="polite">${esc(syncLabel())}</span><button class="item-star" data-action="toggle-star" data-kind="note" data-id="${esc(note.id)}" aria-label="${state.starred?.some(item=>item.kind==="note"&&item.id===note.id)?"Unstar":"Star"} note" aria-pressed="${!!state.starred?.some(item=>item.kind==="note"&&item.id===note.id)}" title="Star note">${icon("star")}</button><button class="doc-comments-button" type="button" data-comment-action="toggle" aria-controls="note-comments" aria-expanded="true"><span id="doc-comments-label">Comments</span></button><button class="doc-save-button" type="button" data-doc-action="save">Save note</button></div>
    </header>
    ${documentToolbar()}
    ${recovery ? `<div class="doc-recovery-notice" role="status">${esc(recovery)}</div>` : ""}
    <div class="doc-workspace" id="doc-workspace"><aside class="doc-outline doc-outline-hidden" aria-label="Document outline"><div class="doc-outline-title">Document outline</div><div id="doc-outline-items"></div></aside>
      <div class="doc-sheet-area doc-zoom-100" id="doc-sheet-area"><div class="doc-ruler" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span></div><div class="doc-paper"><div id="note-body" role="textbox" aria-label="Note body" aria-multiline="true" contenteditable="true" spellcheck="true" data-placeholder="Start writing…">${body}</div><section class="doc-empty-hint" hidden>${icon("note")}<h3>Your next idea starts here</h3><p>Write directly on the page. Type / to insert a block.</p><button type="button" class="doc-start-writing button primary" data-doc-action="start-writing">Start writing</button></section></div><div class="doc-page-caption">NOX Archive document · <span data-account-sync-label>${esc(syncLabel())}</span></div></div>
    ${commentsPanel()}</div><footer class="doc-statusbar"><span id="doc-word-count"></span><span>Editing</span></footer>
    <dialog class="doc-dialog" id="doc-dialog" aria-labelledby="doc-dialog-title"><form method="dialog"><div class="doc-dialog-heading"><h2 id="doc-dialog-title"></h2><button type="button" data-doc-action="close-dialog" aria-label="Close dialog">${icon("close")}</button></div><div id="doc-dialog-content"></div><div class="doc-dialog-actions"><button type="button" data-doc-action="close-dialog">Close</button></div></form></dialog>
  </section>`;
}

/**
 * Connects safe Range-based rich editing, undo, menus and debounced persistence to the active note.
 * @param {object} options Editor integration.
 * @param {object} options.state Current workspace, with note objects to update.
 * @param {Function} options.save Persists current state; false indicates a failed write.
 * @param {Function} options.onStatus Announces explicit save or error messages.
 * @returns {Function} Cleanup that flushes edits and removes every listener.
 */
export function bindDocumentEditor({ state, save, onStatus = () => {} }) {
  const root = document.querySelector(".docs-app");
  if (!root) return () => true;
  const editor = root.querySelector("#note-body");
  const note = state.notes.find((item) => item.id === root.dataset.note);
  const status = root.querySelector("#doc-save-status");
  const dialog = root.querySelector("#doc-dialog");
  let range = null, dirty = false, timer, history = [{ html: editor.innerHTML, text: editor.innerText }], historyIndex = 0;
  let recoveredOriginal = String(note.html || "").length > DOCUMENT_HTML_LIMIT, edited = false;
  const typing = new Map();
  let comments = null;

  /** Returns an editor-contained selection, restoring the last safe range when toolbar focus moves. @returns {Range} Editable selection. */
  function selectionRange() {
    const selection = window.getSelection();
    if (selection.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) return selection.getRangeAt(0);
    if (range && editor.contains(range.commonAncestorContainer)) return range.cloneRange();
    const fallback = document.createRange(); fallback.selectNodeContents(editor); fallback.collapse(false); return fallback;
  }

  /** Selects a safe document range. @param {Range} next Range to focus. */
  function selectRange(next) { editor.focus({ preventScroll: true }); const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(next); range = next.cloneRange(); }

  /** Updates word counts, outline and available history controls from the actual document. */
  function updateChrome() {
    const text = editor.innerText.trim();
    root.querySelector(".doc-empty-hint").hidden=!!text||root.classList.contains("is-writing");
    const words = text ? text.split(/\s+/u).length : 0;
    root.querySelector("#doc-word-count").textContent = `${words} ${words === 1 ? "word" : "words"} · ${Array.from(text).length} characters`;
    const headings = [...editor.querySelectorAll("h1,h2,h3")];
    root.querySelector("#doc-outline-items").innerHTML = headings.length ? headings.map((heading, index) => `<button type="button" data-doc-outline="${index}" class="outline-${heading.tagName.toLowerCase()}">${esc(heading.textContent || "Untitled heading")}</button>`).join("") : '<p>Headings you add to the document will appear here.</p>';
    root.querySelectorAll('[data-doc-action="undo"]').forEach((button) => button.disabled = historyIndex <= 0);
    root.querySelectorAll('[data-doc-action="redo"]').forEach((button) => button.disabled = historyIndex >= history.length - 1);
    updateFormattingState();
    comments?.refresh();
  }

  /** Reflects the current insertion point's supported font, size, paragraph and emphasis in the toolbar. */
  function updateFormattingState() {
    const selected = selectionRange();
    const parent = selected.startContainer.nodeType === 1 ? selected.startContainer : selected.startContainer.parentElement;
    for (const [action, tag] of [["bold","strong,b"],["italic","em,i"],["underline","u"]]) {
      const formatted = parent.closest(tag);
      const active = selected.collapsed ? typing.has(action) || (formatted && editor.contains(formatted)) : selectionFormatted(selected, tag);
      root.querySelectorAll(`[data-doc-action="${action}"][aria-pressed]`).forEach((button) => button.setAttribute("aria-pressed", String(!!active)));
    }
    let font = null, size = null, element = parent;
    while (element && editor.contains(element)) {
      for (const name of element.classList) {
        if (!font && /^doc-font-[a-z]+$/.test(name)) font = name.slice(9);
        if (!size && /^doc-size-(10|12|14|18|24|36)$/.test(name)) size = name.slice(9);
      }
      element = element.parentElement;
    }
    const paragraph = parent.closest("p,h1,h2,h3,blockquote");
    const block = paragraph && editor.contains(paragraph) ? paragraph.tagName.toLowerCase() : "p";
    root.querySelector("#doc-paragraph").value = block;
    root.querySelector("#doc-font").value = typing.get("font")?.className.slice(9) || font || "sans";
    root.querySelector("#doc-size").value = typing.get("size")?.className.slice(9) || size || ({h1:"24",h2:"18",h3:"14"}[block]) || "12";
  }

  /** Tests whether every selected nonempty text run has the requested emphasis. @param {Range} selected Selected document range. @param {string} selector Equivalent formatting tags. @returns {boolean} Whether the selection is wholly emphasized. */
  function selectionFormatted(selected, selector) {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT); let node, found = false;
    while ((node = walker.nextNode())) {
      if (!selected.intersectsNode(node)) continue;
      const start = node === selected.startContainer ? selected.startOffset : 0;
      const end = node === selected.endContainer ? selected.endOffset : node.length;
      if (!node.textContent.slice(start, end).trim()) continue;
      found = true; const format = node.parentElement.closest(selector);
      if (!format || !editor.contains(format)) return false;
    }
    return found;
  }

  /** Persists safe HTML and a plain-body projection used in project lists. @param {boolean} notify Whether to announce an explicit save. @returns {boolean} Whether browser persistence succeeded. */
  function saveNow(notify = false) {
    clearTimeout(timer);
    if(!dirty&&!edited&&!recoveredOriginal){if(notify)onStatus("Note is already saved on this browser.");return true;}
    const html = editor.innerHTML;
    const text = editor.innerText.replace(/\r/g, "");
    let sanitized;
    try {
      if (text.length > DOCUMENT_TEXT_LIMIT) throw new RangeError("This document exceeds the supported 8 MB text capacity. Your original text is retained.");
      if (recoveredOriginal && !edited) throw new RangeError("The oversized original formatting has not been overwritten. Download the text or edit the plain-text recovery before saving.");
      sanitized = sanitizeDocumentHtml(html);
      assertNoteCapacity(note,{...note,body:text,html:sanitized});
    } catch (error) {
      dirty = true; status.textContent = "Not saved · Document limit reached"; onStatus(error.message); return false;
    }
    const previous = { body: note.body, html: note.html, hadHtml: Object.hasOwn(note, "html"),lastMutationId:note.lastMutationId };
    note.html = sanitized; note.body = text;note.lastMutationId=mutationKey(editor,{html:sanitized,body:text});
    let ok = false;
    try { ok = save() !== false; } catch { ok = false; }
    if (!ok) { note.body = previous.body;note.lastMutationId=previous.lastMutationId; if (previous.hadHtml) note.html = previous.html; else delete note.html; }
    else recoveredOriginal = false;
    dirty = !ok; status.textContent = ok ? syncLabel() : "Not saved · Choose Save note to retry";
    if (notify || !ok) onStatus(ok ? "Document saved on this browser." : "Document could not be saved. Browser storage may be full.");
    return ok;
  }

  /** Records an editing operation and schedules a bounded local save. */
  function changed() {
    edited = true;
    const html = editor.innerHTML;
    if (history[historyIndex].html !== html) {
      history = history.slice(0, historyIndex + 1); history.push({ html, text: editor.innerText });
      while (history.length > 1 && (history.length > 30 || history.reduce((total, item) => total + item.html.length, 0) > 4_000_000)) history.shift();
      historyIndex = history.length - 1;
    }
    dirty = true; status.textContent = "Saving…"; clearTimeout(timer); timer = setTimeout(() => saveNow(), 350); updateChrome();
  }

  /** Restores an undo or redo snapshot. @param {number} direction History offset. */
  function restoreHistory(direction) {
    const next = historyIndex + direction;
    if (next < 0 || next >= history.length) return;
    historyIndex = next;
    try { editor.innerHTML = sanitizeDocumentHtml(history[next].html); }
    catch { editor.innerHTML = plainDocumentHtml(history[next].text); onStatus("Undo restored the complete text. Oversized formatting was omitted from this recovery."); }
    range = null; typing.clear(); dirty = true; edited = true; updateChrome(); saveNow(); selectRange(selectionRange());
  }

  /** Inserts a safe node and places the cursor after it. @param {Node} node Text or sanitized DOM fragment. */
  function insert(node) {
    const selected = selectionRange(); selected.deleteContents();
    const last = node.nodeType === 11 ? node.lastChild : node;
    selected.insertNode(node);
    if (last) { selected.setStartAfter(last); selected.collapse(true); }
    if (last?.nodeType === 1) mergeInlineRuns(last.parentElement);
    selectRange(selected); changed();
  }

  /** Coalesces adjacent equivalent inline runs so styled typing does not create a wrapper for every character. @param {Element} parent Parent containing freshly inserted inline content. */
  function mergeInlineRuns(parent) {
    if (!parent || !editor.contains(parent)) return;
    const inlineTags = new Set(["SPAN","STRONG","B","EM","I","U","S","A"]);
    let node = parent.firstChild;
    while (node) {
      const next = node.nextSibling;
      if (node.nodeType === 1 && next?.nodeType === 1 && inlineTags.has(node.tagName) && node.tagName === next.tagName && node.className === next.className && node.getAttribute("href") === next.getAttribute("href")) {
        while (next.firstChild) node.append(next.firstChild);
        next.remove(); mergeInlineRuns(node); continue;
      }
      node = next;
    }
    parent.normalize();
  }

  /** Applies inline emphasis or a finite presentation class to the selection. @param {string} key Format identity. @param {string} tag Safe element tag. @param {string} className Optional supported class. */
  function inline(key, tag, className = "") {
    const selected = selectionRange();
    if (selected.collapsed) {
      if (typing.get(key)?.tag === tag && typing.get(key)?.className === className) typing.delete(key); else typing.set(key, { tag, className });
      selectRange(selected); updateChrome(); return;
    }
    const parent = selected.commonAncestorContainer.nodeType === 1 ? selected.commonAncestorContainer : selected.commonAncestorContainer.parentElement;
    const selector = ({strong:"strong,b",em:"em,i",u:"u"})[tag] || tag;
    const existing = parent.closest(selector);
    if (!className && existing && editor.contains(existing)) {
      const first = document.createRange(); first.selectNodeContents(existing); first.setEnd(selected.startContainer, selected.startOffset);
      const last = document.createRange(); last.selectNodeContents(existing); last.setStart(selected.endContainer, selected.endOffset);
      const before = first.cloneContents(), middle = selected.cloneContents(), after = last.cloneContents();
      const fragment = document.createDocumentFragment();
      if (before.textContent) { const prefix = existing.cloneNode(false); prefix.append(before); fragment.append(prefix); }
      const start = document.createTextNode(""), end = document.createTextNode(""); fragment.append(start, middle, end);
      if (after.textContent) { const suffix = existing.cloneNode(false); suffix.append(after); fragment.append(suffix); }
      existing.replaceWith(fragment); const next = document.createRange(); next.setStartAfter(start); next.setEndBefore(end); selectRange(next); start.remove(); end.remove(); changed(); return;
    }
    if (!className && selectionFormatted(selected, selector)) {
      const contents = selected.extractContents();
      for (const formatted of [...contents.querySelectorAll(selector)]) formatted.replaceWith(...formatted.childNodes);
      const start = document.createTextNode(""), end = document.createTextNode("");
      const fragment = document.createDocumentFragment(); fragment.append(start, contents, end); selected.insertNode(fragment);
      const next = document.createRange(); next.setStartAfter(start); next.setEndBefore(end); selectRange(next); start.remove(); end.remove(); changed(); return;
    }
    const element = document.createElement(tag); if (className) element.className = className;
    element.append(selected.extractContents()); selected.insertNode(element); selected.selectNodeContents(element); selectRange(selected); changed();
  }

  /** Finds leaf paragraphs intersecting the current selection. @returns {Array<Element>} Selected blocks. */
  function blocks() {
    const selected = selectionRange();
    let result = [...editor.querySelectorAll("p,h1,h2,h3,blockquote,li")].filter((element) => selected.intersectsNode(element) && !element.querySelector("p,h1,h2,h3,li"));
    if (selected.collapsed) { let parent = selected.startContainer.nodeType === 1 ? selected.startContainer : selected.startContainer.parentElement; parent = parent.closest("p,h1,h2,h3,blockquote,li"); result = parent && editor.contains(parent) ? [parent] : []; }
    if (!result.length) { const paragraph = document.createElement("p"); while (editor.firstChild) paragraph.append(editor.firstChild); editor.append(paragraph); result = [paragraph]; }
    return result;
  }

  /** Replaces selected paragraph tags without changing their text or inline formatting. @param {string} tag Safe block tag. */
  function paragraph(tag) {
    for (const block of blocks()) { const replacement = document.createElement(tag); replacement.className = block.className; while (block.firstChild) replacement.append(block.firstChild); block.replaceWith(replacement); }
    range = null; changed(); selectRange(selectionRange());
  }

  /** Applies a supported alignment to selected blocks. @param {string} alignment left, center or right. */
  function align(alignment) { for (const block of blocks()) { block.classList.remove("doc-align-left", "doc-align-center", "doc-align-right"); block.classList.add(`doc-align-${alignment}`); } changed(); selectRange(selectionRange()); }

  /** Toggles the selected blocks into a semantic ordered or unordered list. @param {string} tag List tag. */
  function list(tag) {
    const selected = blocks(); const existing = selected[0].closest("ul,ol");
    if (existing && editor.contains(existing)) {
      if (existing.tagName.toLowerCase() === tag) { const fragment = document.createDocumentFragment(); for (const item of [...existing.children]) { const p = document.createElement("p"); while (item.firstChild) p.append(item.firstChild); fragment.append(p); } existing.replaceWith(fragment); }
      else { const replacement = document.createElement(tag); while (existing.firstChild) replacement.append(existing.firstChild); existing.replaceWith(replacement); }
    } else {
      const container = document.createElement(tag); selected[0].before(container);
      for (const block of selected) { const item = document.createElement("li"); while (block.firstChild) item.append(block.firstChild); container.append(item); block.remove(); }
    }
    range = null; changed(); selectRange(selectionRange());
  }

  /** Opens a focused native modal for an editor utility. @param {string} title Dialog title. @param {string} html Safe module-controlled markup. */
  function openUtility(title, html) {
    root.querySelector("#doc-dialog-title").textContent = title; root.querySelector("#doc-dialog-content").innerHTML = html;
    dialog.showModal(); dialog.querySelector("input,button")?.focus();
  }

  /** Offers a safe link editor while retaining the document selection. */
  function linkDialog() {
    range = selectionRange().cloneRange();
    openUtility("Insert link", `<label>Text<input id="doc-link-text" maxlength="500" value="${esc(range.toString())}" placeholder="Text to display"></label><label>Link<input id="doc-link-url" type="url" placeholder="https://example.com"></label><p id="doc-link-error" role="status"></p><button type="button" class="doc-save-button" data-doc-action="confirm-link">Apply link</button>`);
  }

  /** Creates a user-requested plain-text download. */
  function download() {
    const url = URL.createObjectURL(new Blob([editor.innerText], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${String(note.author || "NOX Archive-note").replace(/[^\p{L}\p{N}_-]/gu,"_").slice(0, 50)}.txt`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Runs a supported menu or toolbar command. @param {string} action Command name. */
  function command(action) {
    root.querySelectorAll(".doc-menu[open],.doc-compact-more[open]").forEach((element) => element.open = false);
    if(action==="start-writing"){root.classList.add("is-writing");root.querySelector(".doc-empty-hint").hidden=true;editor.focus();}
    else if (action === "save") saveNow(true);
    else if (action === "undo") restoreHistory(-1);
    else if (action === "redo") restoreHistory(1);
    else if (action === "bold") inline(action, "strong");
    else if (action === "italic") inline(action, "em");
    else if (action === "underline") inline(action, "u");
    else if (action.startsWith("align-")) align(action.slice(6));
    else if (action === "bullets" || action === "numbers") list(action === "bullets" ? "ul" : "ol");
    else if (action === "link") linkDialog();
    else if (action === "confirm-link") {
      const href = documentLink(root.querySelector("#doc-link-url").value.trim());
      const text = root.querySelector("#doc-link-text").value.trim();
      if (!href || !text) { root.querySelector("#doc-link-error").textContent = "Enter link text and an http, https or email address."; return; }
      const anchor = document.createElement("a"); anchor.href = href; anchor.rel = "noopener noreferrer"; anchor.textContent = text; dialog.close(); insert(anchor);
    } else if (action === "select-all") { const all = document.createRange(); all.selectNodeContents(editor); selectRange(all); }
    else if (action === "clear") { editor.innerHTML = plainDocumentHtml(editor.innerText); typing.clear(); range = null; changed(); }
    else if (action === "outline") root.querySelector(".doc-outline").classList.toggle("doc-outline-hidden");
    else if (action === "zoom-reset") { root.querySelector("#doc-zoom").value = "100"; root.querySelector("#doc-sheet-area").className = "doc-sheet-area doc-zoom-100"; }
    else if (action === "download") download();
    else if (action === "print") window.print();
    else if (action === "close-dialog") dialog.close();
    else if (action === "word-count") openUtility("Word count", `<p>${esc(root.querySelector("#doc-word-count").textContent)}</p>`);
    else if (action === "shortcuts") openUtility("Keyboard shortcuts", "<p><kbd>Ctrl / Cmd + B</kbd> Bold</p><p><kbd>Ctrl / Cmd + I</kbd> Italic</p><p><kbd>Ctrl / Cmd + U</kbd> Underline</p><p><kbd>Ctrl / Cmd + S</kbd> Save</p><p><kbd>Ctrl / Cmd + Z</kbd> Undo</p><p><kbd>Ctrl / Cmd + Shift + Z</kbd> Redo</p>");
    else if (action === "about") openUtility("About this document", `<p>Written by ${esc(note.author || "you")}. This is a NOX Archive document.</p><p>Guest documents stay on this browser. Sign in to sync your account documents between web and Android.</p>`);
  }

  /** Captures document selection changes without retaining ranges from another screen. */
  function selectionChanged() { const selection = window.getSelection(); if (selection.rangeCount && editor.contains(selection.getRangeAt(0).commonAncestorContainer)) { range = selection.getRangeAt(0).cloneRange(); updateFormattingState(); } }

  /** Keeps toolbar clicks from collapsing a text selection. @param {MouseEvent} event Pointer press. */
  function pointer(event) { if (event.target.closest(".doc-toolbar button")) event.preventDefault(); }

  /** Dispatches a module-owned command or outline jump. @param {MouseEvent} event User click. */
  function clicked(event) {
    const activeMenu = event.target.closest(".doc-menu,.doc-compact-more");
    root.querySelectorAll(".doc-menu[open],.doc-compact-more[open]").forEach((item) => { if (item !== activeMenu) item.open = false; });
    const control = event.target.closest("[data-doc-action]");
    if (control) { event.preventDefault(); command(control.dataset.docAction); }
    const outline = event.target.closest("[data-doc-outline]");
    if (outline) { const heading = editor.querySelectorAll("h1,h2,h3")[Number(outline.dataset.docOutline)]; heading?.scrollIntoView({ block: "center", behavior: "smooth" }); editor.focus({ preventScroll: true }); }
  }

  /** Updates finite format selections and zoom controls. @param {Event} event Field change. */
  function controlChanged(event) {
    const field = event.target;
    if (field.id === "doc-paragraph" && ["p","h1","h2","h3","blockquote"].includes(field.value)) paragraph(field.value);
    if (field.id === "doc-font" && DOC_FONT_IDS.includes(field.value)) inline("font", "span", `doc-font-${field.value}`);
    if (field.id === "doc-size" && ["10","12","14","18","24","36"].includes(field.value)) inline("size", "span", `doc-size-${field.value}`);
    if (field.id === "doc-zoom" && ["75","100","125"].includes(field.value)) root.querySelector("#doc-sheet-area").className = `doc-sheet-area doc-zoom-${field.value}`;
  }

  /** Applies pending styles to subsequently typed text without deprecated editing commands. @param {InputEvent} event Browser input intent. */
  function beforeInput(event) {
    if (event.inputType === "insertText" && editor.innerText.length - selectionRange().toString().length + (event.data?.length || 0) > DOCUMENT_TEXT_LIMIT) { event.preventDefault(); onStatus("This local document supports up to 8 MB of text. Existing text is retained; shorten it or download the full text."); return; }
    if (event.inputType === "insertText" && event.data && typing.size) {
      event.preventDefault(); let node = document.createTextNode(event.data);
      for (const {tag,className} of typing.values()) { const parent = document.createElement(tag); if (className) parent.className = className; parent.append(node); node = parent; }
      insert(node);
    }
  }

  /** Sanitizes pasted formatting before it enters the visible document. @param {ClipboardEvent} event User paste. */
  function pasted(event) {
    event.preventDefault();
    const plain = event.clipboardData.getData("text/plain");
    const remaining = DOCUMENT_TEXT_LIMIT - editor.innerText.length + selectionRange().toString().length;
    if (plain.length > remaining) { onStatus("That paste exceeds the 8 MB text document limit. Nothing was inserted."); return; }
    try {
      const html = sanitizeDocumentHtml(event.clipboardData.getData("text/html") || plainDocumentHtml(plain));
      insert(document.createRange().createContextualFragment(html));
    } catch (error) { onStatus(error.message); }
  }

  /** Restricts dropped content to plain text instead of inserting external images or unsafe rich HTML. @param {DragEvent} event Drop operation. */
  function dropped(event) { event.preventDefault(); const text = event.dataTransfer.getData("text/plain"); if (text.length > DOCUMENT_TEXT_LIMIT - editor.innerText.length + selectionRange().toString().length) { onStatus("That text exceeds the document limit. Nothing was inserted."); return; } if (text) insert(document.createTextNode(text)); }

  /** Provides standard keyboard formatting, saving and history shortcuts. @param {KeyboardEvent} event Key press. */
  function keyed(event) {
    if (event.target.matches("input,textarea")) return;
    if (event.key === "Escape") { root.querySelectorAll(".doc-menu[open],.doc-compact-more[open]").forEach((item) => item.open = false); return; }
    if (!(event.ctrlKey || event.metaKey) || dialog.open) return;
    const key = event.key.toLowerCase();
    const action = ({b:"bold",i:"italic",u:"underline",s:"save",z:event.shiftKey ? "redo" : "undo",y:"redo"})[key];
    if (action) { event.preventDefault(); command(action); }
  }

  /** Warns before closing only when the current changes could not be saved. @param {BeforeUnloadEvent} event Browser close event. */
  function beforeUnload(event) { if (dirty && !saveNow()) { event.preventDefault(); event.returnValue = ""; } }

  root.addEventListener("click", clicked); root.addEventListener("mousedown", pointer); root.addEventListener("change", controlChanged); root.addEventListener("keydown", keyed);
  editor.addEventListener("input", changed); editor.addEventListener("beforeinput", beforeInput); editor.addEventListener("paste", pasted); editor.addEventListener("drop", dropped);
  document.addEventListener("selectionchange", selectionChanged); window.addEventListener("beforeunload", beforeUnload);
  const toolbarCleanup=observeDocumentToolbar(root);
  comments = bindNoteComments({root,editor,note,flush:()=>saveNow(),save,onNotice:onStatus});
  const commandsCleanup=bindDocumentCommands({root,editor,note,getRange:selectionRange,selectRange,command,paragraph,changed,saveNow,onStatus});
  updateChrome();
  return (force=false) => { if (dirty && !saveNow() && !force) return false; clearTimeout(timer); commandsCleanup();toolbarCleanup();comments.cleanup(); root.removeEventListener("click", clicked); root.removeEventListener("mousedown", pointer); root.removeEventListener("change", controlChanged); root.removeEventListener("keydown", keyed); editor.removeEventListener("input", changed); editor.removeEventListener("beforeinput", beforeInput); editor.removeEventListener("paste", pasted); editor.removeEventListener("drop", dropped); document.removeEventListener("selectionchange", selectionChanged); window.removeEventListener("beforeunload", beforeUnload); if (dialog.open) dialog.close(); return true; };
}








