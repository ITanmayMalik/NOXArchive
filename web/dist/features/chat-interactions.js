const REACTIONS = [
  ["👍", "thumbs up"], ["❤️", "heart"], ["🎉", "celebration"],
  ["👀", "eyes"], ["✅", "check mark"], ["🙏", "thanks"],
];

/**
 * Gives legacy or duplicate records stable linkable identities without changing their content.
 * @param {object} state Browser-local workspace.
 * @returns {boolean} Whether a migration must be persisted.
 */
export function ensureMessageIds(state) {
  const seen = new Set(); let changed = false;
  for (const message of state.messages || []) {
    if (typeof message.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(message.id) || seen.has(message.id)) {
      message.id = crypto.randomUUID(); changed = true;
    }
    seen.add(message.id);
  }
  return changed;
}

/**
 * Constructs a link that identifies a local conversation and message, rather than its current scroll position.
 * @param {string} base Current page URL.
 * @param {string} channel Conversation ID.
 * @param {string} messageId Stable message ID.
 * @returns {string} Message permalink for the same browser-local workspace.
 */
export function messageLink(base, channel, messageId) {
  const url = new URL(base);
  const path = `chats/${encodeURIComponent(channel)}/${encodeURIComponent(messageId)}`;
  if (url.hash) url.hash = path; // the older hash-addressed app
  else url.pathname = `/${path}`;
  return url.href;
}

/**
 * Runs optimistic local mutations with per-conversation in-flight guards and replay receipts.
 * @param {object} callbacks State, persistence, render and announcement callbacks.
 * @returns {Function} A runner accepting key, mutationId, apply, rollback and completion callbacks.
 */
export function createChatMutations({ getState, save, onChange, onNotice = () => {} }) {
  const pending = new Set(); const completed = new Set();
  return async ({ key, mutationId = crypto.randomUUID(), apply, rollback, onSuccess, onFailure, onSettled, failureMessage }) => {
    if (pending.has(key) || completed.has(mutationId)) return false;
    pending.add(key);
    try {
      apply(getState(), mutationId);
      onChange();
      if ((await save(getState())) === false) throw Error("Local save failed");
      completed.add(mutationId);
      onSuccess?.();
      return true;
    } catch {
      rollback(getState(), mutationId);
      onFailure?.();
      onNotice(failureMessage || "That change could not be saved. Please try again.");
      return false;
    } finally {
      pending.delete(key);
      onChange();
      onSettled?.();
    }
  };
}

/**
 * Toggles one person's membership in a bounded reaction without modifying the original record.
 * @param {object} message Current message.
 * @param {string} emoji Supported preset reaction.
 * @param {string} actor Stable local identity.
 * @returns {object} Updated reaction map.
 */
export function toggleMessageReaction(message, emoji, actor = "You") {
  if (!REACTIONS.some(([symbol]) => symbol === emoji)) throw Error("Unsupported reaction");
  const reactions = { ...message.reactions };
  const people = Array.isArray(reactions[emoji]) ? [...new Set(reactions[emoji].filter(person => typeof person === "string"))] : [];
  reactions[emoji] = people.includes(actor) ? people.filter(person => person !== actor) : [...people, actor];
  if (!reactions[emoji].length) delete reactions[emoji];
  return reactions;
}

/**
 * Provides the bounded reaction vocabulary for accessible picker and pill rendering.
 * @returns {Array<Array<string>>} Emoji and human-readable labels.
 */
export function messageReactions() { return REACTIONS; }

/**
 * Binds chat actions once through delegation; persistence can be synchronous or asynchronous.
 * @param {object} options getState, ui, save, onChange and onNotice callbacks.
 * @returns {Function} Removes all event handlers when the application is torn down.
 */
export function bindChatInteractions({ getState, ui, save, onChange, onNotice = () => {} }) {
  ui.chatDrafts ||= {}; ui.chatFailedDrafts ||= {}; ui.chatBeforeEditDrafts ||= {};
  ui.chatPendingIds ||= new Set(); ui.chatRetryMutations ||= {};
  ui.chatBusyChannels ||= new Set();
  ui.chatEditingByChannel ||= {}; ui.chatReplyByChannel ||= {};
  const run = createChatMutations({ getState, save, onChange, onNotice });

  /** @returns {string} Conversation in the visible composer, if present. */
  function channel() { return document.querySelector('#message-form input[name="channel"]')?.value || ""; }
  /** @param {string} id Message identity. @returns {object|undefined} Current message. */
  function find(id) { return getState().messages.find(message => message.id === id); }
  /** @param {string} id Conversation ID. @returns {object|undefined} Its active own-message edit. */
  function activeEdit(id = channel()) {
    const candidate = find(ui.chatEditingByChannel[id] || ui.chatEditingId);
    return candidate?.channel === id && candidate.sender === "You" && !candidate.hiddenForYou && !candidate.unsentAt ? candidate : undefined;
  }
  /** @param {string} id Conversation ID. @returns {object|undefined} Its current reply target. */
  function activeReply(id = channel()) {
    const candidate = find(ui.chatReplyByChannel[id] || ui.chatReplyId);
    return candidate?.channel === id && !candidate.hiddenForYou && !candidate.unsentAt ? candidate : undefined;
  }
  /** Restores keyboard focus without changing scroll position. */
  function focusComposer() {
    const field = document.querySelector("#message-body");
    field?.focus({ preventScroll: true });
    if (field) field.setSelectionRange(field.value.length, field.value.length);
  }
  /**
   * Restores the draft that existed before quick-edit began.
   * @param {boolean} render Whether to redraw and refocus immediately.
   */
  function cancelEdit(render = true) {
    const id = channel();
    ui.chatDrafts[id] = ui.chatBeforeEditDrafts[id] ?? "";
    delete ui.chatBeforeEditDrafts[id]; delete ui.chatEditingByChannel[id];
    if (find(ui.chatEditingId)?.channel === id) ui.chatEditingId = null;
    if (render) { onChange(); focusComposer(); }
  }
  /**
   * Opens an authorized own-message edit while retaining the previous unsent draft.
   * @param {object} message Existing own message.
   */
  function edit(message) {
    if (message.sender !== "You" || message.channel !== channel() || ui.chatPendingIds.has(message.id)) return;
    if (!activeEdit(message.channel)) ui.chatBeforeEditDrafts[message.channel] = ui.chatDrafts[message.channel] || "";
    ui.chatEditingId = message.id; ui.chatReplyId = null; ui.chatMenuId = null; ui.chatReactionId = null;
    ui.chatEditingByChannel[message.channel] = message.id; delete ui.chatReplyByChannel[message.channel];
    ui.chatDrafts[message.channel] = message.body;
    onChange(); focusComposer();
  }
  /**
   * Announces an invalid send and leaves the user's input in place.
   * @param {HTMLTextAreaElement} field Current message field.
   * @param {string} message Actionable validation feedback.
   */
  function invalid(field, message) {
    field.setCustomValidity(message); field.reportValidity();
    field.closest("form").classList.add("chat-action-error");
    navigator.vibrate?.(18);
    onNotice(message);
  }
  /**
   * Sends or edits once, rendering before persistence and restoring only the affected record on failure.
   * @param {SubmitEvent} event Captured message-form submission.
   */
  function submit(event) {
    const form = event.target;
    if (!form.matches?.("#message-form")) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const field = form.querySelector("#message-body"); const text = field.value.trim(); const id = channel();
    if(ui.chatBusyChannels.has(id))return;
    if (!text) { invalid(field, "Write a message before sending."); return; }
    if (text.length > 4000) { invalid(field, "Use 4,000 characters or fewer."); return; }
    const editing = activeEdit(id) || null;
    const reply = activeReply(id);
    const retry = ui.chatRetryMutations[id];
    const mutationId = retry?.body === text && retry.editingId === editing?.id ? retry.mutationId : crypto.randomUUID();
    const messageId = editing?.id || (retry?.mutationId === mutationId ? retry.messageId : crypto.randomUUID());
    const draft = field.value; const previousReplyId = reply?.id; const previousEditingId = editing?.id;
    void run({
      key: `thread:${id}`, mutationId,
      failureMessage: "Your message could not be saved. Your text has been kept so you can retry.",
      apply(state, operation) {
        ui.chatDrafts[id] = "";
        delete ui.chatReplyByChannel[id]; delete ui.chatEditingByChannel[id];
        if (ui.chatReplyId === previousReplyId) ui.chatReplyId = null;
        if (ui.chatEditingId === previousEditingId) ui.chatEditingId = null;
        ui.chatMenuId = null; ui.chatReactionId = null; ui.chatPendingIds.add(messageId);
        ui.chatBusyChannels.add(id);
        if (editing) {
          const index = state.messages.findIndex(message => message.id === messageId);
          state.messages[index] = { ...editing, body: text, editedAt: new Date().toISOString(), lastMutationId: operation };
        } else if (!state.messages.some(message => message.clientMutationId === operation)) {
          state.messages.push({ id: messageId, channel: id, sender: "You", body: text,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            createdAt: new Date().toISOString(), clientMutationId: operation,
            ...(reply?.channel === id ? { replyTo: { id: reply.id, sender: reply.sender, body: reply.body.slice(0, 240) } } : {}) });
        }
      },
      rollback(state, operation) {
        const index = state.messages.findIndex(message => message.id === messageId);
        if (editing && state.messages[index]?.lastMutationId === operation) state.messages[index] = editing;
        else if (!editing) state.messages = state.messages.filter(message => message.clientMutationId !== operation);
      },
      onSuccess() {
        ui.chatPendingIds.delete(messageId); delete ui.chatRetryMutations[id]; delete ui.chatFailedDrafts[id];
        ui.chatBusyChannels.delete(id);
        if(retry?.mutationId===mutationId&&!editing)onNotice("Message saved on this browser.");
        if (editing) {
          const beforeEdit = ui.chatBeforeEditDrafts[id];
          if (beforeEdit) ui.chatDrafts[id] = [...new Set([ui.chatDrafts[id], beforeEdit].filter(Boolean))].join("\n\n");
          delete ui.chatBeforeEditDrafts[id]; onNotice("Message updated.");
        }
      },
      onFailure() {
        ui.chatPendingIds.delete(messageId);
        ui.chatBusyChannels.delete(id);
        ui.chatRetryMutations[id] = { body: text, editingId: editing?.id, mutationId, messageId };
        if (!ui.chatDrafts[id]) {
          ui.chatDrafts[id] = draft;
          if (previousReplyId) ui.chatReplyByChannel[id] = previousReplyId;
          if (previousEditingId) ui.chatEditingByChannel[id] = previousEditingId;
          if (channel() === id) { ui.chatReplyId = previousReplyId; ui.chatEditingId = previousEditingId; }
        } else ui.chatFailedDrafts[id] = draft;
      },
      onSettled() { if (channel() === id) requestAnimationFrame(focusComposer); },
    });
  }
  /**
   * Applies one reaction optimistically while preserving unrelated channels on rollback.
   * @param {object} message Target message.
   * @param {string} emoji Supported reaction.
   * @param {boolean} keyboard Whether to return keyboard focus to the reaction afterward.
   */
  function react(message, emoji, keyboard = false) {
    if (!REACTIONS.some(([symbol]) => symbol === emoji) || message.unsentAt || message.hiddenForYou || ui.chatBusyChannels.has(message.channel)) return;
    const before = message;
    void run({ key: `thread:${message.channel}`,
      apply(state, operation) {
        ui.chatBusyChannels.add(message.channel);
        const index = state.messages.findIndex(item => item.id === message.id);
        state.messages[index] = { ...message, reactions: toggleMessageReaction(message, emoji), lastMutationId: operation };
        ui.chatReactionId = null; ui.chatMenuId = null;
      },
      rollback(state, operation) {
        const index = state.messages.findIndex(item => item.id === message.id);
        if (state.messages[index]?.lastMutationId === operation) state.messages[index] = before;
      },
      onSuccess() { ui.chatBusyChannels.delete(message.channel); },
      onFailure() { ui.chatBusyChannels.delete(message.channel); },
      onSettled() {
        if (keyboard) requestAnimationFrame(() => {
          const row = document.getElementById(`message-${message.id}`);
          (row?.querySelector(`.message-reaction[data-emoji="${CSS.escape(emoji)}"]`) || row?.querySelector(".message-more-button"))?.focus({ preventScroll: true });
        });
      },
    });
  }
  /**
   * Handles progressive-disclosure controls without interfering with other workspace commands.
   * @param {MouseEvent} event Delegated click.
   */
  async function click(event) {
    if(event.target.closest?.('[data-chat-action="focus-composer"]')){event.preventDefault();focusComposer();return;}
    const button = event.target.closest("[data-chat-action]");
    if (!button) {
      if ((ui.chatReactionId || ui.chatMenuId) && !event.target.closest(".message-actions, .reaction-picker, .message-options")) {
        ui.chatReactionId = null; ui.chatMenuId = null; onChange();
      }
      return;
    }
    event.preventDefault(); event.stopPropagation();
    const action = button.dataset.chatAction; const message = find(button.dataset.messageId);
    if (action === "cancel-edit") { cancelEdit(); return; }
    if (action === "cancel-reply") { delete ui.chatReplyByChannel[channel()]; ui.chatReplyId = null; onChange(); focusComposer(); return; }
    if (action === "restore-draft") {
      const id = channel(); ui.chatDrafts[id] = [ui.chatDrafts[id], ui.chatFailedDrafts[id]].filter(Boolean).join("\n\n");
      delete ui.chatFailedDrafts[id]; onChange(); focusComposer(); return;
    }
    if (!message || message.channel !== channel() || message.hiddenForYou || message.unsentAt && action!=="menu") return;
    if (action === "menu") {
      ui.chatMenuId = ui.chatMenuId === message.id ? null : message.id;
      ui.chatReactionId = null; onChange();
      document.querySelector(`#message-${CSS.escape(message.id)} .message-options button`)?.focus({ preventScroll: true });
    }
    if (action === "react") { ui.chatReactionId = ui.chatReactionId === message.id ? null : message.id; ui.chatMenuId = message.id; onChange(); document.querySelector(".reaction-picker button")?.focus({ preventScroll: true }); }
    if (action === "reaction") react(message, button.dataset.emoji, event.detail === 0);
    if (action === "reply") {
      if (activeEdit()) cancelEdit(false);
      ui.chatReplyId = message.id; ui.chatReplyByChannel[message.channel] = message.id;
      ui.chatMenuId = null; ui.chatReactionId = null; onChange(); focusComposer();
    }
    if (action === "edit") edit(message);
    if (action === "copy") {
      const link = messageLink(location.href, message.channel, message.id);
      try { await navigator.clipboard.writeText(link); onNotice("Message link copied. It opens this browser’s local workspace."); }
      catch { onNotice(`Clipboard unavailable. Message link: ${link}`); }
      if (ui.chatMenuId === message.id) {
        ui.chatMenuId = null; ui.chatReactionId = null; onChange();
        if (event.detail === 0) document.getElementById(`message-${message.id}`)?.querySelector(".message-more-button")?.focus({ preventScroll: true });
      }
    }
  }
  /**
   * Supports quick edit and closes chat overlays without consuming unrelated shortcuts.
   * @param {KeyboardEvent} event Keyboard event.
   */
  function keydown(event) {
    const toolbar = event.target.closest?.(".reaction-picker, .message-actions, .message-options");
    if (toolbar && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      const buttons = [...toolbar.querySelectorAll("button:not(:disabled)")];
      if (!buttons.length) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const index = buttons.indexOf(event.target);
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
        : (index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) + buttons.length) % buttons.length;
      buttons.forEach((button, i) => { button.tabIndex = i === next ? 0 : -1; }); buttons[next].focus(); return;
    }
    if (event.key === "Escape" && (ui.chatMenuId || ui.chatReactionId)) {
      const id = ui.chatMenuId; ui.chatMenuId = null; ui.chatReactionId = null; event.preventDefault(); event.stopImmediatePropagation(); onChange();
      document.querySelector(`#message-${CSS.escape(id || "")} .message-more-button`)?.focus({ preventScroll: true }); return;
    }
    if (event.target.id !== "message-body" || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key === "ArrowUp" && !event.target.value && !activeEdit()) {
      const last = getState().messages.filter(message => message.channel === channel() && message.sender === "You" && !message.hiddenForYou && !message.unsentAt && !ui.chatPendingIds.has(message.id)).at(-1);
      if (last) { event.preventDefault(); edit(last); }
    }
    if (event.key === "Escape" && activeEdit()) { event.preventDefault(); event.stopImmediatePropagation(); cancelEdit(); }
    else if (event.key === "Escape" && activeReply()) {
      event.preventDefault(); event.stopImmediatePropagation();
      delete ui.chatReplyByChannel[channel()]; ui.chatReplyId = null; onChange(); focusComposer();
    }
  }
  /** @param {InputEvent} event Input changes that clear a previous validation error. */
  function input(event) {
    if (event.target.id === "message-body") {
      event.target.setCustomValidity(""); event.target.closest("form").classList.remove("chat-action-error");
    }
  }
  let pressTimer = 0, pressStart = null;
  /** Cancels a pending long-press. */
  function cancelPress() { clearTimeout(pressTimer); pressTimer = 0; pressStart = null; }
  /** Opens the message menu after a deliberate touch or pen long-press on a message bubble. @param {PointerEvent} event Pointer event. */
  function pressDown(event) {
    cancelPress();
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    const bubble = event.target.closest?.(".message-bubble"); const article = bubble?.closest(".message");
    if (!article || event.target.closest("a,button,.message-options,.reaction-picker")) return;
    pressStart = { x: event.clientX, y: event.clientY };
    pressTimer = setTimeout(() => {
      const message = find(article.dataset.messageId);
      pressTimer = 0;
      if (!message || message.channel !== channel() || message.hiddenForYou || message.unsentAt) return;
      ui.chatMenuId = message.id; ui.chatReactionId = null; onChange();
      navigator.vibrate?.(10);
      document.querySelector(`#message-${CSS.escape(message.id)} .message-options button`)?.focus({ preventScroll: true });
    }, 500);
  }
  /** Cancels the long-press when the finger travels, so scrolling never opens the menu. @param {PointerEvent} event Pointer event. */
  function pressMove(event) { if (pressStart && Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y) > 10) cancelPress(); }
  document.addEventListener("pointerdown", pressDown, true);
  document.addEventListener("pointermove", pressMove, true);
  for (const type of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(type, cancelPress, true);
  document.addEventListener("contextmenu", (event) => { if (event.target.closest?.("body[data-view=\"chats\"] .message-bubble") && ui.chatMenuId) event.preventDefault(); }, true);
  document.addEventListener("submit", submit, true);
  document.addEventListener("click", click, true);
  document.addEventListener("keydown", keydown, true);
  document.addEventListener("input", input, true);
  return () => {
    document.removeEventListener("submit", submit, true); document.removeEventListener("click", click, true);
    document.removeEventListener("keydown", keydown, true); document.removeEventListener("input", input, true);
  };
}
