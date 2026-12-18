import {esc} from "../store.js";
import {passageAnchor, resolvePassage, passageRange} from "./note-anchors.js";
import {mutationKey} from "./mutation-keys.js";
import {assertNoteCapacity} from "./plans.js";
const drafts = new Map();
/** Clears account-specific in-memory discussion drafts before switching owners. */
export function clearNoteDrafts(){drafts.clear();}

/** Renders an explicit, accessible comment destination beside the writing surface. @returns {string} Panel markup. */
export function commentsPanel() {
  return `<aside class="note-comments" id="note-comments" aria-label="Note comments"><header><div><h2>Comments <span id="note-comment-count">0</span></h2><p>Comments stay linked to the text you select.</p></div><button type="button" data-comment-action="close" aria-label="Close comments">×</button></header><div id="note-comment-list" aria-live="polite"></div><p id="note-comment-selection-help">Select text on the page, then choose <strong>+</strong> beside the selection.</p><form id="note-comment-form" hidden><label for="note-comment-body">Add a comment</label><blockquote id="note-comment-quote" hidden></blockquote><button type="button" class="comment-clear" data-comment-action="clear" hidden>Cancel comment</button><textarea id="note-comment-body" rows="3" maxlength="2000" required placeholder="Write a comment…"></textarea><div class="comment-compose-footer"><small>Saved in this browser</small><button type="submit" class="comment-primary">Post comment</button></div><p id="note-comment-error" role="status"></p></form></aside>`;
}

/** Renders `@mentions` as highlighted pill chips inside escaped comment text. */
function renderCommentText(text, selfNames = [], allowEveryone = false) {
  const escaped = esc(text);
  const selfSet = new Set((selfNames || []).map((v) => String(v || "").trim().toLowerCase().replace(/^@/, "")).filter(Boolean));
  return escaped.replace(/(^|[\s([{"':;,])@([a-z0-9_.-]{2,32}|everyone)/gi, (full, pre, handle) => {
    const k = handle.toLowerCase();
    if (k === "everyone" && !allowEveryone) return full;
    const isSelf = selfSet.has(k) || (allowEveryone && k === "everyone");
    return `${pre}<span class="comment-mention-chip${isSelf ? " is-self" : ""}">@${handle}</span>`;
  });
}

/** Connects passage selection, persistent discussion threads and non-destructive text highlights. @param {object} options Editor integration. @param {Element} options.root Document screen. @param {Element} options.editor Rich editor. @param {object} options.note Note record. @param {Function} options.flush Saves current document before a comment mutation. @param {Function} options.save Persists workspace. @returns {object} Refresh and cleanup functions. */
export function bindNoteComments({root,editor,note,flush,save,onNotice=()=>{},getMembers=()=>[],canEveryone=()=>false,selfNames=[]}) {
  const panel = root.querySelector("#note-comments"), list = root.querySelector("#note-comment-list"), field = root.querySelector("#note-comment-body");
  const picker = document.createElement("div"); picker.className = "note-comment-mentions"; picker.setAttribute("role", "listbox"); picker.hidden = true;
  field?.parentNode?.insertBefore(picker, field);
  let activeField = null, activeMention = null;
  const add=document.createElement("button");add.type="button";add.className="note-selection-add";add.setAttribute("popover","manual");add.setAttribute("aria-label","Add comment");add.title="Comment on selected text (Ctrl+Alt+M)";add.textContent="+";add.disabled=true;document.body.append(add);
  let pending = drafts.get(note.id)?.anchor || null;
  /** Reads threads from legacy notes without requiring a storage migration. @returns {Array<object>} Existing discussion threads. */
  const comments = () => Array.isArray(note.comments) ? note.comments : [];
  field.value = drafts.get(note.id)?.body || "";

  function updateMentionMenu(target) {
    if (!target || !target.matches("#note-comment-body, .comment-reply-form input")) { picker.hidden = true; return; }
    const pos = target.selectionStart ?? target.value.length, before = target.value.slice(0, pos);
    const hit = /(^|[\s([{"':;,])@([a-z0-9_.\s-]{0,32})$/i.exec(before);
    if (!hit) { picker.hidden = true; activeMention = null; return; }
    const query = hit[2].trim().toLowerCase();
    const listMembers = [...(getMembers() || [])];
    if (canEveryone()) listMembers.push({ name: "everyone", handle: "everyone", isEveryone: true });
    const matched = listMembers.filter((m) => !query || m.name?.toLowerCase().includes(query) || m.handle?.toLowerCase().includes(query)).slice(0, 6);
    if (!matched.length) { picker.hidden = true; activeMention = null; return; }
    activeField = target;
    activeMention = { start: pos - hit[2].length - 1, end: pos };
    target.parentNode.insertBefore(picker, target);
    picker.innerHTML = matched.map((m) => `<button type="button" data-note-mention="${esc(m.handle || m.name)}"><strong>${m.isEveryone ? "@everyone" : `@${esc(m.handle || m.name)}`}</strong><small>${m.isEveryone ? "Notify project" : esc(m.name)}</small></button>`).join("");
    picker.hidden = false;
  }

  /** Updates panel visibility and the header's accessible expanded state. @param {boolean} open Whether comments are shown. */
  function show(open) { panel.hidden = !open; root.classList.toggle("comments-open",open); root.querySelector('[data-comment-action="toggle"]').setAttribute("aria-expanded",String(open)); }

  /** Renders escaped thread content while preserving the new-comment draft. */
  function render() {
    const entries = comments(), open = entries.filter(comment=>!comment.resolved).length, allowAll = canEveryone();
    root.querySelector("#note-comment-count").textContent = String(open);
    root.querySelector("#doc-comments-label").textContent = `Comments${entries.length ? ` (${open})` : ""}`;
    list.innerHTML = entries.length ? entries.map(comment=>`<article class="comment-thread ${comment.resolved ? "is-resolved" : ""}" data-thread="${esc(comment.id)}"><div class="comment-meta"><span class="comment-avatar">YO</span><strong>${esc(comment.author || "You")}</strong><time>${esc(new Date(comment.createdAt).toLocaleDateString(undefined,{month:"short",day:"numeric"}))}</time></div>${comment.anchor ? `<button type="button" class="comment-passage" data-comment-action="locate" data-comment-id="${esc(comment.id)}">${esc(comment.anchor.quote)}</button><small class="comment-anchor-status"></small>` : '<small class="comment-document-label">Earlier unlinked comment</small>'}<p class="comment-text">${renderCommentText(comment.body, selfNames, allowAll)}</p>${(comment.replies || []).map(reply=>`<div class="comment-reply"><strong>${esc(reply.author || "You")}</strong><p>${renderCommentText(reply.body, selfNames, allowAll)}</p></div>`).join("")}<div class="comment-thread-actions"><button type="button" data-comment-action="resolve" data-comment-id="${esc(comment.id)}">${comment.resolved ? "Reopen" : "Resolve"}</button><span>${comment.resolved ? "Resolved" : "Open"}</span>${comment.author === "You" ? `<button type="button" data-comment-action="delete" data-comment-id="${esc(comment.id)}">Delete</button>` : ""}</div>${!comment.resolved&&comment.anchor ? `<form class="comment-reply-form" data-comment-id="${esc(comment.id)}"><label class="sr-only" for="reply-${esc(comment.id)}">Reply to comment</label><input id="reply-${esc(comment.id)}" name="reply" required maxlength="2000" placeholder="Reply (type @ to mention)…"><button type="submit" aria-label="Post reply">Reply</button></form>` : ""}</article>`).join("") : '<div class="comments-empty"><span aria-hidden="true">☷</span><h3>Start a conversation</h3><p>Select the words you want to discuss, then choose the <strong>+</strong> button beside the selection or press <strong>Ctrl/⌘ + Alt + M</strong>.</p></div>';
    refresh();
  }

  /** Paints live anchors using the CSS Highlight API, leaving saved HTML and editing history untouched. */
  function refresh() {
    const ranges = [], text = editor.textContent;
    for (const comment of comments()) {
      const offsets = resolvePassage(text,comment.anchor), range = passageRange(editor,offsets);
      if (range && !comment.resolved) ranges.push(range);
      const thread = [...list.querySelectorAll("[data-thread]")].find(node=>node.dataset.thread===comment.id);
      const status = thread?.querySelector(".comment-anchor-status");
      if (status) status.textContent = offsets ? "Linked passage" : "Original passage changed or removed";
    }
    if (globalThis.CSS?.highlights && globalThis.Highlight) CSS.highlights.set("note-comments",new Highlight(...ranges));
  }

  /** Captures native text selection without treating a caret or outside selection as a passage. @returns {boolean} Whether this is an actual selected passage in the editor. */
  function selection() {
    const selected = getSelection();
    if (!selected?.rangeCount) {add.disabled=true;positionAdd();return false;}
    const range = selected.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) {add.disabled=true;positionAdd();return false;}
    if(range.collapsed&&document.activeElement!==editor&&!editor.contains(document.activeElement)){add.disabled=true;return false;}
    const before = document.createRange(); before.selectNodeContents(editor); before.setEnd(range.startContainer,range.startOffset);
    pending = passageAnchor(editor.textContent,before.toString().length,before.toString().length+range.toString().length);
    add.disabled=!pending;updateQuote();positionAdd();return !!pending;
  }

  /** Displays the exact pending quote without replacing a typed comment. */
  function updateQuote() {
    const quote = panel.querySelector("#note-comment-quote"); quote.hidden = !pending; quote.textContent = pending?.quote || "";
    panel.querySelector('[data-comment-action="clear"]').hidden = !pending;
    panel.querySelector("#note-comment-form").hidden=!pending;
    panel.querySelector("#note-comment-selection-help").hidden=!!pending;
    panel.querySelector('#note-comment-form [type="submit"]').disabled=!pending||!resolvePassage(editor.textContent,pending);
    if(!pending){add.disabled=true;if(add.matches(":popover-open"))add.hidePopover();}
  }

  /** Saves a thread mutation atomically and retains the form on failure. @param {Function} mutate Applies the requested change. @returns {boolean} Save result. */
  function commit(mutate) {
    const error = root.querySelector("#note-comment-error");
    if (!flush()) { error.textContent = "Save the document before posting. Your comment is still here."; return false; }
    const previous = note.comments;
    note.comments = structuredClone(comments()); mutate(note.comments);
    try{assertNoteCapacity({...note,comments:previous},note);}catch(reason){note.comments=previous;error.textContent=reason.message;return false;}
    let saved = false; try { saved = save() !== false; } catch { saved = false; }
    if (!saved) { note.comments = previous; error.textContent = "Comment could not be saved. Your draft is still here. Check browser storage and try again."; return false; }
    error.textContent = ""; render(); return true;
  }

  /** Posts a comment or reply without submitting the document editor. @param {SubmitEvent} event Form submission. */
  function submit(event) {
    if (!event.target.matches("#note-comment-form,.comment-reply-form")) return;
    event.preventDefault(); event.stopPropagation();
    const isMain = event.target.id === "note-comment-form";
    const bodyText = isMain ? field.value.trim() : event.target.elements.reply.value.trim();
    if (!bodyText || bodyText.length > 2000) return;
    if (canEveryone() && /(^|[\s([{"':;,])@everyone(?![\w])/i.test(bodyText)) {
      if (typeof confirm === "function" && !confirm("Notify @everyone in this project about this comment?")) return;
    }
    if (isMain) {
      const body = bodyText;
      if (!pending || !resolvePassage(editor.textContent,pending)) { root.querySelector("#note-comment-error").textContent = "Select text on the page before posting. If the passage changed, select it again."; return; }
      const operation=mutationKey(event.target,{note:note.id,body,anchor:pending});
      if (commit(entries=>{if(!entries.some(item=>item.id===operation))entries.push({id:operation,clientMutationId:operation,author:"You",body,anchor:pending,createdAt:Date.now(),resolved:false,replies:[]});})) { field.value="";drafts.delete(note.id);pending=null;getSelection()?.removeAllRanges();updateQuote();picker.hidden=true;editor.focus({preventScroll:true}); }
    } else {
      const body = bodyText, key = event.target.dataset.commentId;
      const operation=mutationKey(event.target,{thread:key,body});
      commit(entries=>{const thread=entries.find(item=>item.id===key); if(thread&&!thread.resolved&&thread.anchor) {thread.replies ||= [];if(!thread.replies.some(item=>item.id===operation))thread.replies.push({id:operation,clientMutationId:operation,author:"You",body,createdAt:Date.now()});}});
      picker.hidden = true;
    }
  }

  /** Opens discussion, jumps to a passage, or resolves a thread. @param {MouseEvent} event Explicit comment control. */
  function click(event) {
    const pickBtn = event.target.closest?.("[data-note-mention]");
    if (pickBtn && activeField && activeMention) {
      event.preventDefault();
      const inserted = `@${pickBtn.dataset.noteMention} `;
      activeField.value = `${activeField.value.slice(0, activeMention.start)}${inserted}${activeField.value.slice(activeMention.end)}`;
      const nextPos = activeMention.start + inserted.length;
      activeField.focus(); activeField.setSelectionRange?.(nextPos, nextPos);
      picker.hidden = true; activeMention = null;
      if (activeField === field) draft();
      return;
    }
    const button = event.target.closest("[data-comment-action]"); if (!button) return;
    event.preventDefault(); const action = button.dataset.commentAction;
    if (action === "toggle") { const opening=panel.hidden;show(opening);if(opening&&getComputedStyle(panel).position==="static")panel.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}); }
    if (action === "close") show(false);
    if (action === "add") { const captured=selection();show(true);if(!captured){root.querySelector("#note-comment-error").textContent="Select text on the page first.";editor.focus({preventScroll:true});return;}field.focus();field.scrollIntoView({block:"nearest"}); }
    if (action === "clear") { pending=null;field.value="";drafts.delete(note.id);getSelection()?.removeAllRanges();updateQuote();editor.focus({preventScroll:true}); }
    const comment = comments().find(item=>item.id===button.dataset.commentId);
    if (action === "resolve" && comment) commit(entries=>{const target=entries.find(item=>item.id===comment.id);target.resolved=!target.resolved;});
    if(action==="delete"&&comment&&comment.author==="You") {const previous=structuredClone(comment),index=comments().findIndex(item=>item.id===comment.id),excerpt=String(comment.body||comment.text||"Comment").slice(0,60);if(commit(entries=>entries.splice(index,1)))onNotice(`Deleted comment “${excerpt}”.`,()=>{note.comments ||= [];if(!note.comments.some(item=>item.id===previous.id))note.comments.splice(Math.min(index,note.comments.length),0,previous);},{label:"Restore comment",done:`Restored comment “${excerpt}”.`});}
    if (action === "locate" && comment) {
      const range = passageRange(editor,resolvePassage(editor.textContent,comment.anchor));
      if (range) {editor.focus({preventScroll:true});getSelection().removeAllRanges();getSelection().addRange(range);range.startContainer.parentElement.scrollIntoView({block:"center",behavior:"smooth"});}
    }
  }

  /** Retains in-progress comment text while navigating between local notes. */
  function draft() { drafts.set(note.id,{body:field.value,anchor:pending}); }
  /** Avoids losing a native selection when pressing the passage comment tool. @param {MouseEvent} event Pointer press. */
  function pointer(event) { if(event.target===add) event.preventDefault(); }
  /** Shows only one small control beside a real native text selection. */
  function positionAdd(){const selected=getSelection(),range=selected?.rangeCount?selected.getRangeAt(0):null;if(!range||range.collapsed||!editor.contains(range.commonAncestorContainer)||!range.toString().trim()||panel.contains(document.activeElement)){if(add.matches(":popover-open"))add.hidePopover();return;}const rect=[...range.getClientRects()].at(-1)||range.getBoundingClientRect();if(rect.bottom<56||rect.top>innerHeight){if(add.matches(":popover-open"))add.hidePopover();return;}add.style.left=`${Math.max(8,Math.min(rect.right+8,innerWidth-48))}px`;add.style.top=`${Math.max(60,Math.min(rect.bottom+6,innerHeight-48))}px`;add.disabled=false;if(!add.matches(":popover-open"))add.showPopover();}
  /** Opens a passage-bound draft without turning the entire block into a selection. */
  function beginComment(){if(!selection())return;show(true);if(add.matches(":popover-open"))add.hidePopover();field.focus();field.scrollIntoView({block:"nearest"});}
  /** Offers a keyboard alternative to the floating plus. @param {KeyboardEvent} event Editor shortcut. */
  function shortcut(event){if(event.key==="Escape"&&add.matches(":popover-open")){add.hidePopover();return;}if((event.ctrlKey||event.metaKey)&&event.altKey&&event.key.toLowerCase()==="m"){event.preventDefault();beginComment();}}
  /** Hides the floating affordance when focus enters the discussion composer. */
  function focus(){if(panel.contains(document.activeElement)&&add.matches(":popover-open"))add.hidePopover();}
  /** Handles typing inside doc comment and reply fields for `@mention` suggestions. */
  function commentInput(event) {
    if (event.target === field) draft();
    updateMentionMenu(event.target);
  }
  add.addEventListener("mousedown",pointer);add.addEventListener("click",beginComment);document.addEventListener("keydown",shortcut);document.addEventListener("focusin",focus);document.addEventListener("scroll",positionAdd,true);window.addEventListener("resize",positionAdd);
  root.addEventListener("click",click);root.addEventListener("submit",submit);root.addEventListener("mousedown",pointer);root.addEventListener("input",commentInput);document.addEventListener("selectionchange",selection);
  show(false);render();updateQuote();
  return {refresh,cleanup:()=>{draft();add.remove();picker.remove();document.removeEventListener("keydown",shortcut);document.removeEventListener("focusin",focus);document.removeEventListener("scroll",positionAdd,true);window.removeEventListener("resize",positionAdd);root.removeEventListener("click",click);root.removeEventListener("submit",submit);root.removeEventListener("mousedown",pointer);root.removeEventListener("input",commentInput);document.removeEventListener("selectionchange",selection);globalThis.CSS?.highlights?.delete("note-comments");}};
}




