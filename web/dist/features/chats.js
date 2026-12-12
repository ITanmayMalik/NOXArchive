import {voiceButton} from "./voice-typing.js";
import {currentPlan} from "./plans.js";
import { esc, initials } from "../store.js";
import { icon } from "../icons.js";
import { messageReactions } from "./chat-interactions.js";
import {projectIcon} from "./project-create-data.js";
import {conversationMessages,highlightMessage} from "./message-data.js";
import {messageOptions,receiptMarkup} from "./message-options.js";


/**
 * Renders a channel or direct conversation with its active state and latest local activity.
 * @param {object} conversation Project or private conversation.
 * @param {object} state Current workspace data.
 * @param {boolean} direct Whether this is a direct conversation.
 * @param {string} activeId Selected conversation ID.
 * @returns {string} Escaped conversation row.
 */
function conversationRow(conversation, state, direct, activeId) {
  const visible=conversationMessages(state,conversation.id),last=visible.at(-1),unread=visible.filter(message=>message.sender!=="You"&&!message.localReadAt&&!message.unsentAt).length;
  const name = conversation.name;
  return `<button class="conversation ${direct ? "direct-row" : "channel-row"} ${activeId === conversation.id ? "selected" : ""}"
    data-action="open-chat" data-id="${conversation.id}" aria-pressed="${activeId === conversation.id}">
    ${direct?`<span class="avatar ${conversation.color || "violet"}" aria-hidden="true">${esc(initials(conversation.name))}</span>`:`<span class="conversation-project-icon">${projectIcon(conversation)}</span>`}
    <span class="conversation-copy"><strong>${esc(name)}</strong><small>${esc(last?.unsentAt?"Message was unsent":last?.body || "No messages yet")}</small></span>
    <span class="conversation-time">${esc(last?.time || "")}${unread?`<span class="conversation-unread" aria-label="${unread} unread messages on this device">${unread}</span>`:""}</span>
  </button>`;
}

/**
 * Renders a compact message bubble, grouping consecutive messages from one author.
 * @param {object} message Local message and its sender.
 * @param {number} index Message position.
 * @param {Array<object>} messages Conversation messages.
 * @param {object} ui Transient menu, reaction and pending state.
 * @returns {string} Escaped message content.
 */
function messageRow(message, index, messages, ui, state) {
  const color = message.sender === "You" ? "mine" : message.sender === "Maya Chen" ? "peach" : "blue";
  const grouped = index > 0 && !message.replyTo && messages[index-1].sender === message.sender && messages[index-1].time === message.time;
  const open = ui.chatMenuId === message.id;
  const pending = !!ui.chatPendingIds?.has(message.id);
  const busy = !!ui.chatBusyChannels?.has(message.channel);
  const id = esc(message.id || "");
  const reactions = messageReactions().map(([emoji, label]) => {
    const authors = Array.isArray(message.reactions?.[emoji]) ? [...new Set(message.reactions[emoji].filter(person => typeof person === "string"))] : [];
    return authors.length ? `<button type="button" class="message-reaction ${authors.includes("You") ? "is-mine" : ""}" data-chat-action="reaction" data-message-id="${id}" data-emoji="${emoji}" aria-pressed="${authors.includes("You")}" aria-label="${esc(label)}: ${authors.length} ${authors.length === 1 ? "reaction" : "reactions"}" ${busy ? "disabled" : ""}><span aria-hidden="true">${emoji}</span><span>${authors.length}</span></button>` : "";
  }).join("");
  const parent=message.replyTo?state.messages.find(item=>item.id===message.replyTo.id):null;
  const quote = !message.unsentAt&&message.replyTo ? `<a class="message-quote" href="#chats/${encodeURIComponent(message.channel)}/${encodeURIComponent(message.replyTo.id)}"><strong>${esc(message.replyTo.sender)}</strong><span>${esc(parent?.unsentAt?"Message was unsent":message.replyTo.body)}</span></a>` : "";
  return `<article id="message-${id}" data-message-id="${id}" class="message ${message.sender === "You" ? "own" : ""} ${grouped ? "message-grouped" : ""} ${pending ? "message-pending" : ""} ${open ? "message-menu-open" : ""}" aria-label="Message from ${esc(message.sender)}">
    <span class="avatar small ${color}" aria-hidden="true">${message.photo?`<img src="${esc(message.photo)}" alt="">`:esc(initials(message.sender))}</span>
    <div class="message-content"><div class="message-meta"><strong>${esc(message.sender)}</strong><time>${pending ? "Saving…" : esc(message.time)}</time></div>
    ${!message.unsentAt&&message.forwardedFrom?'<span class="message-forwarded">↪ Forwarded</span>':""}${quote}<div class="message-bubble ${message.unsentAt?"message-tombstone":""}" dir="auto">${message.unsentAt?"You unsent this message.":highlightMessage(message.body,ui.chatMessageQueries?.[message.channel]||"")}</div>
    <div class="message-footnotes">${message.starredByYou&&!message.unsentAt?'<span title="Starred message" aria-label="Starred message">★</span>':""}${message.pinnedByYou&&!message.unsentAt?'<span title="Pinned for you" aria-label="Pinned for you">⚑</span>':""}${message.editedAt&&!message.unsentAt ? '<span class="message-edited">edited</span>' : ""}${receiptMarkup(message,pending)}</div>${pending ? '<span class="sr-only" role="status">Saving locally…</span>' : ""}
    ${reactions ? `<div class="message-reactions" aria-label="Reactions">${reactions}</div>` : ""}</div>
    <button type="button" class="message-more-button" data-chat-action="menu" data-message-id="${id}" aria-label="More message actions" aria-haspopup="menu" aria-expanded="${open&&ui.chatReactionId!==message.id}" aria-controls="message-options-${id}" title="Message actions">${icon("more")}</button>
    <div class="message-actions" id="message-menu-${id}" role="toolbar" aria-label="Message actions" ${message.unsentAt?"hidden":""}>
      <button type="button" data-chat-action="react" data-message-id="${id}" aria-label="Add reaction" title="Add reaction" ${busy ? "disabled" : ""}>☺</button>
      <button type="button" data-chat-action="reply" data-message-id="${id}" aria-label="Reply to message" title="Reply">${icon("undo")}</button>
      <button type="button" data-chat-action="copy" data-message-id="${id}" aria-label="Copy message link" title="Copy link">${icon("link")}</button>
      ${message.sender === "You" ? `<button type="button" data-chat-action="edit" data-message-id="${id}" aria-label="Edit message" title="Edit message" ${pending || busy ? "disabled" : ""}>Edit</button>` : ""}
    </div>
    ${open&&ui.chatReactionId!==message.id?messageOptions(message):""}
    ${ui.chatReactionId === message.id ? `<div class="reaction-picker" role="menu" aria-label="Choose a reaction">${messageReactions().map(([emoji, label], index) => `<button type="button" role="menuitem" tabindex="${index === 0 ? 0 : -1}" data-chat-action="reaction" data-message-id="${id}" data-emoji="${emoji}" aria-label="React with ${label}" title="${label}">${emoji}</button>`).join("")}</div>` : ""}
  </article>`;
}

/**
 * Presents the exact reply or edit context, with a keyboard-accessible cancellation action.
 * @param {object} state Local workspace.
 * @param {object} ui Current composer state.
 * @param {string} channel Conversation being composed.
 * @returns {string} Context and recoverable-draft banners.
 */
function composerContext(state, ui, channel) {
  const edit = state.messages.find(message => message.id === (ui.chatEditingByChannel?.[channel] || ui.chatEditingId) && message.channel === channel && message.sender === "You");
  const reply = state.messages.find(message => message.id === (ui.chatReplyByChannel?.[channel] || ui.chatReplyId) && message.channel === channel);
  const target = edit || reply;
  const failed = ui.chatFailedDrafts?.[channel];
  return `${target ? `<div class="composer-context ${edit ? "is-editing" : ""}"><div><strong>${edit ? "Editing your message" : `Replying to ${esc(target.sender)}`}</strong><span>${esc(target.body.slice(0, 160))}</span></div><button type="button" data-chat-action="${edit ? "cancel-edit" : "cancel-reply"}" aria-label="${edit ? "Cancel editing" : "Cancel reply"}" title="Cancel">${icon("close")}</button></div>` : ""}${failed ? '<div class="composer-failed-draft"><span>A previous message was not saved.</span><button type="button" data-chat-action="restore-draft">Restore text</button></div>' : ""}`;
}

/**
 * Renders a quiet conversation directory and focused message stream within the shared application shell.
 * @param {object} state Current browser-local workspace.
 * @param {object} ui Selected conversation, tab and search state.
 * @returns {string} Complete messaging workspace markup.
 */
export function chats(state, ui) {
  const direct = ui.chatTab === "direct";
  const channels = direct ? currentPlan().directMessages?state.directs:[] : [...(currentPlan().standaloneGroups?state.groupChats||[]:[]),...state.projects];
  const query = (ui.chatQuery || "").toLowerCase();
  const filtered = channels.filter((channel) => channel.name.toLowerCase().includes(query));
  const active = channels.find((channel) => channel.id === ui.channel) || channels[0];
  const messageQuery=ui.chatMessageQueries?.[active?.id]||"",messageFilter=ui.chatMessageFilters?.[active?.id]||"all";
  const allMessages=active?conversationMessages(state,active.id):[],messages=active?conversationMessages(state,active.id,messageQuery,messageFilter):[];
  const pinned=allMessages.filter(message=>message.pinnedByYou&&!message.unsentAt),starred=allMessages.filter(message=>message.starredByYou&&!message.unsentAt);
  const name = active ? active.name : "Select a conversation";
  const editing=messages.some(message=>message.id===(ui.chatEditingByChannel?.[active?.id]||ui.chatEditingId)&&message.sender==="You");
  return `<h1 class="sr-only">Chats</h1>
  <section class="chat-layout ${ui.mobileThread ? "show-thread" : ""}">
    <aside class="chat-directory" id="chat-directory" aria-label="Conversations">
      <header class="chat-directory-heading"><h2>Chats</h2>
        <button class="icon-button chat-new-message" data-action="new-message" aria-label="New message" title="New message">${icon("plus")}</button>
      </header>
      <div class="chat-tabs" role="tablist" aria-label="Conversation type">
        <button role="tab" id="project-chat-tab" aria-controls="chat-conversation-panel" tabindex="${direct ? -1 : 0}"
          aria-selected="${!direct}" data-action="chat-tab" data-id="project" class="${!direct ? "selected" : ""}">Group chats</button>
        <button role="tab" id="direct-chat-tab" aria-controls="chat-conversation-panel" tabindex="${direct ? 0 : -1}"
          aria-selected="${direct}" data-action="chat-tab" data-id="direct" class="${direct ? "selected" : ""}">Direct Messages</button>
      </div>
      <label class="search-field chat-search">${icon("search")}<input id="chat-search" type="search"
        value="${esc(ui.chatQuery || "")}" placeholder="Find a conversation" aria-label="Search conversations"></label>
      <div class="chat-section-heading"><span>${query ? "Search results" : "Conversations"}</span><span>${filtered.length}</span></div>
      <div class="conversation-list" id="chat-conversation-panel" role="tabpanel" aria-labelledby="${direct ? "direct-chat-tab" : "project-chat-tab"}">
        ${filtered.map((channel) => conversationRow(channel, state, direct, active?.id)).join("") || `<div class="empty-small">${direct&&!currentPlan().directMessages?"Direct messages require a paid plan. You can still use project chats.":"No matching conversations."}</div>`}
      </div>
    </aside>
    <div class="panel-resizer conversation-resizer" data-resize-panel="conversations" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize conversation sidebar" aria-controls="chat-directory" aria-valuemin="220" aria-valuemax="420" aria-valuenow="300" title="Drag to resize · Arrow keys to adjust · Double-click to reset"></div>
    <section class="chat-thread" aria-label="${esc(active?.name || "Conversation")}">
      <header class="thread-header">
        <button class="icon-button mobile-back" data-action="chat-back" aria-label="Back to conversations">‹</button>
        ${direct?`<span class="avatar thread-avatar ${active?.color || "violet"}" aria-hidden="true">${esc(initials(active?.name || ""))}</span>`:`<span class="thread-project-icon">${projectIcon(active)}</span>`}
        <div class="thread-identity"><h2 class="thread-title"><button class="thread-title-button" data-action="chat-info" data-id="${esc(active?.id||"")}" aria-label="${esc(name)}, conversation details"><span class="thread-title-text">${esc(name)}</span></button></h2><p>${direct ? "Direct message" : `${active?.kind==="group"?"Group chat":"Project chat"} · ${active?.members?.length || 1} members`}</p></div>
        ${active?.kind==="group"&&active.owner===true?`<button class="icon-button" data-social-invite="${esc(active.cloudSpaceId)}" aria-label="Invite by username" title="Invite by username">${icon("plus")}</button>`:""}
        <button type="button" class="icon-button" data-message-action="search" aria-label="Search messages" title="Search messages">${icon("search")}</button><button class="item-star" data-action="toggle-star" data-kind="chat" data-id="${esc(active?.id || "")}" aria-label="${state.starred?.some(item=>item.kind==="chat"&&item.id===active?.id)?"Unstar":"Star"} chat" aria-pressed="${!!state.starred?.some(item=>item.kind==="chat"&&item.id===active?.id)}" title="Star chat">${icon("star")}</button><button class="icon-button thread-details" data-action="chat-info" aria-label="More conversation details" title="Conversation details">${icon("more")}</button>
      </header>
      ${ui.chatSearchChannel===active?.id||messageQuery||messageFilter!=="all"?`<div class="message-search-tools"><label><span class="sr-only">Search messages in this chat</span><input id="message-search" type="search" maxlength="120" value="${esc(messageQuery)}" placeholder="Search messages in this chat"></label><button type="button" class="icon-button" data-message-action="clear-search" aria-label="Close message search">${icon("close")}</button><span class="message-search-count" role="status">${messages.length} ${messages.length===1?"message":"messages"}</span></div>`:""}

      <div class="message-scroll" id="message-scroll">
        <div class="message-history"><div class="date-divider"><span>${messages.length ? "Conversation history" : "No messages yet"}</span></div>
        ${messages.map((message, index) => messageRow(message, index, messages, ui, state)).join("")}${!messages.length&&(messageQuery||messageFilter!=="all")?'<div class="chat-empty"><h3>No matching messages</h3><p>Try another search or filter.</p><button type="button" class="button secondary" data-message-action="clear-search">Clear filters</button></div>':!messages.length ? `<div class="chat-empty">${icon("chats")}<h3>${active?"Start the conversation":"Choose a conversation"}</h3><p>${active?"Share an update, ask a question, or say hello.":"Open a project chat or start a direct message."}</p><button type="button" class="button primary" ${active?'data-chat-action="focus-composer"':'data-action="new-message"'}>${active?"Write a message":"New message"}</button></div>` : ""}</div>
      </div>
      <form class="composer" id="message-form">
        ${composerContext(state, ui, active?.id)}
        <label class="sr-only" for="message-body">Message ${esc(name)}</label>
        <textarea id="message-body" rows="1" aria-keyshortcuts="Control+Enter Meta+Enter" maxlength="4000" required ${!active ? "disabled" : ""} placeholder="${direct ? `Message ${esc(name)}` : "Write a message…"}"></textarea>
        <div class="composer-bottom"><span>Plain text · Ctrl/Cmd + Enter to send</span>${active?voiceButton("#message-body"):""}
          <button class="send-button" type="submit" aria-label="${editing?"Save message":"Send message"}" title="${editing?"Save changes":"Send message"}" ${!active || ui.chatBusyChannels?.has(active?.id) ? "disabled" : ""}>${icon(editing?"check":"send")}</button></div>
        <input type="hidden" name="channel" value="${active?.id || ""}">
      </form>
      
    </section>
  </section>`;
}




