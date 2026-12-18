import { chatImage, PHOTO_TEXT } from "../../../../dist/features/chat-image.js";
import { memo, useEffect, useLayoutEffect, useRef } from "react";
import { messageReactions } from "../../../../dist/features/chat-interactions.js";
import { messageReceipt } from "../../../../dist/features/message-data.js";
import Icon, { initials } from "../../components/chats/Icon.jsx";
import YouTube from "../../components/YouTube.jsx";
import { youtubeId } from "../../core/youtube.js";
import MessageText from "../../components/chats/MessageText.jsx";
import { useChatUi } from "./store.js";
import { reactTo } from "./actions.js";
import { LONG_PRESS_MS, canSwipeReply, messageMentionsUser, swipeOffset, swipeTriggers } from "./logic.js";

const REACTIONS = messageReactions();
const clean = (m, emoji) => (Array.isArray(m.reactions?.[emoji]) ? [...new Set(m.reactions[emoji].filter((p) => typeof p === "string"))] : []);

/** Legacy receipt button (labels copied from message-options.js). */
function Receipt({ m }) {
  const r = messageReceipt(m, false);
  const visible = m.cloud ? (m.unsentAt ? "Unsent" : m.pending || !m.serverSaved ? "Sending…" : m.readBy?.length ? "Read" : "Sent") : m.unsentAt ? "Unsent locally" : "Saved locally";
  return (
    <button type="button" className="message-receipt" data-message-action="info" data-message-id={m.id} aria-label={`${visible} · ${r.label}`} title={r.label}
      onClick={(e) => { e.stopPropagation(); useChatUi.getState().openDialog({ type: "info", id: m.id }); }}>
      <span aria-hidden="true">{r.symbol}</span><span>{visible}</span>
    </button>
  );
}

/** Popup menu, rendered inside its own article exactly like the legacy template; fixed layout, never scrolls. */
function Options({ m, menu }) {
  const ref = useRef(null), own = m.sender === "You", unsent = !!m.unsentAt;
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const width = Math.min(240, innerWidth - 24); el.style.width = `${width}px`;
    const height = el.offsetHeight, right = menu.fromButton ? menu.x : menu.x + width;
    el.style.left = `${Math.max(12, Math.min(right - width, innerWidth - width - 12))}px`;
    el.style.top = `${Math.max(12, Math.min(menu.y, innerHeight - height - 12))}px`;
    el.querySelector("button")?.focus({ preventScroll: true });
  }, [menu]);
  const ui = useChatUi.getState;
  const items = unsent ? [["info", "Message info"]] : [["reply", "Reply"], ["forward", "Forward"], ...(own ? [["edit", "Edit message"]] : []), ["info", "Message info"]];
  const tail = [["select", "Select"], ["delete", "Delete for me"], ...(own && !unsent ? [["unsend", "Unsend"]] : [])];
  const run = (a) => {
    ui().closeMenu();
    if (a === "reply") ui().setReply(m.channel, m.id);
    else if (a === "edit") ui().setEdit(m.channel, m.id);
    else if (a === "forward") ui().openDialog({ type: "forward", id: m.id });
    else if (a === "info") ui().openDialog({ type: "info", id: m.id });
    else if (a === "select") ui().startSelect(m.id);
    else if (a === "delete") ui().openDialog({ type: "delete", ids: [m.id] });
    else if (a === "unsend") ui().openDialog({ type: "unsend", id: m.id });
  };
  return (
    <div className="message-options" id={`message-options-${m.id}`} role="menu" aria-label="Message options" ref={ref}>
      {[...items, ...tail].map(([a, label], i) => (
        <button key={a} type="button" role="menuitem" tabIndex={i ? -1 : 0} data-message-id={m.id} data-message-action={a === "reply" || a === "edit" ? undefined : a} data-chat-action={a === "reply" || a === "edit" ? a : undefined}
          className={a === "delete" || a === "unsend" ? "message-option-danger" : ""} onClick={() => run(a)}>{label}</button>
      ))}
    </div>
  );
}

/** One message. Memoised on a content signature, so menus and selection elsewhere never re-render it. */
function MessageRow({ message: m, sig, grouped, parentUnsent, query, flash, onQuote, projectDocs, mentionOpts }) {
  const own = m.sender === "You", unsent = !!m.unsentAt, color = own ? "mine" : m.sender === "Maya Chen" ? "peach" : "blue";
  const mentioned = !unsent && !!mentionOpts && messageMentionsUser(m.body, mentionOpts.selfNames, { allowEveryone: mentionOpts.allowEveryone });
  const menu = useChatUi((s) => (s.menu?.id === m.id ? s.menu : null));
  const selecting = useChatUi((s) => s.selecting);
  const checked = useChatUi((s) => s.selected.includes(m.id));
  const open = !!menu, picker = open && menu.picker;
  const swipeRef = useRef(null), press = useRef({ timer: 0, x: 0, y: 0, mode: "", touchedAt: 0 });
  const getUi = useChatUi.getState;
  useEffect(() => {
    if (!open) return;
    const close = () => useChatUi.getState().closeMenu();
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close(); document.querySelector(`#message-${CSS.escape(m.id)} .message-more-button`)?.focus({ preventScroll: true }); return; }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) || false) return;
      const pop = document.querySelector(`#message-${CSS.escape(m.id)} .message-options, #message-${CSS.escape(m.id)} .reaction-picker`); if (!pop) return;
      const b = [...pop.querySelectorAll("button")], i = b.indexOf(document.activeElement); e.preventDefault();
      const n = e.key === "Home" ? 0 : e.key === "End" ? b.length - 1 : (i + (e.key === "ArrowUp" ? -1 : 1) + b.length) % b.length;
      b.forEach((x, j) => { x.tabIndex = j === n ? 0 : -1; }); b[n].focus();
    };
    const outside = (e) => { if (!e.target.closest?.(".message-options,.reaction-picker,.message-more-button,.message-actions")) close(); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", outside, true); document.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open, m.id]);

  const clearTimer = () => { clearTimeout(press.current.timer); press.current.timer = 0; };
  const reset = (animate) => { const el = swipeRef.current; if (!el) return; el.style.transition = animate ? "transform 160ms var(--ease, ease)" : "none"; el.style.transform = ""; };
  const onContext = (e) => {
    if (getSelection()?.toString()) return;
    e.preventDefault();
    if (Date.now() - press.current.touchedAt < 1200 || unsent && false) return;
    getUi().openMenu(m.id, e.clientX, e.clientY);
  };
  const down = (e) => {
    if (e.pointerType === "mouse" || !e.isPrimary || e.target.closest("a,button")) return;
    const p = press.current; p.touchedAt = Date.now(); p.x = e.clientX; p.y = e.clientY; p.mode = "";
    if (selecting) return;
    clearTimer();
    p.timer = setTimeout(() => { p.timer = 0; p.mode = "press"; navigator.vibrate?.(10); getUi().startSelect(m.id); reset(true); }, LONG_PRESS_MS);
  };
  const move = (e) => {
    const p = press.current; if (e.pointerType === "mouse" || p.mode === "press" || p.mode === "scroll" || !p.touchedAt) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.mode && Math.hypot(dx, dy) > 10) {
      clearTimer();
      if (canSwipeReply(m) && !selecting && dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.5) { p.mode = "swipe"; e.currentTarget.setPointerCapture?.(e.pointerId); } else p.mode = "scroll";
    }
    if (p.mode === "swipe") { const el = swipeRef.current; el.style.transition = "none"; el.style.transform = `translateX(${swipeOffset(dx)}px)`; }
  };
  const up = (e) => {
    const p = press.current; clearTimer();
    if (p.mode === "swipe") { if (swipeTriggers(e.clientX - p.x)) { navigator.vibrate?.(8); getUi().setReply(m.channel, m.id); } reset(true); }
    p.mode = "";
  };
  const rowClick = (e) => { if (selecting) { e.preventDefault(); getUi().toggleSelected(m.id); } };
  const toggleMenu = (e) => { const r = e.currentTarget.getBoundingClientRect(); open && !picker ? getUi().closeMenu() : getUi().openMenu(m.id, r.right, r.bottom + 4, true); };
  const openPicker = (e) => { const r = e.currentTarget.getBoundingClientRect(); picker ? getUi().closeMenu() : getUi().openMenu(m.id, r.right, r.bottom + 4, true, true); };
  const copyLink = async () => {
    const link = `${location.origin}/chats/${encodeURIComponent(m.channel)}/${encodeURIComponent(m.id)}`;
    try { await navigator.clipboard.writeText(link); getUi().announce("Message link copied. It opens this browser’s local workspace."); } catch { getUi().announce(`Clipboard unavailable. Message link: ${link}`); }
  };
  const reactions = unsent ? [] : REACTIONS.map(([emoji, label]) => { const who = clean(m, emoji); return who.length ? { emoji, label, n: who.length, mine: who.includes("You") } : null; }).filter(Boolean);

  return (
    <article id={`message-${m.id}`} data-message-id={m.id} aria-label={`Message from ${m.sender}`} onClick={rowClick}
      className={`message ${own ? "own" : ""} ${mentioned ? "is-mentioned" : ""} ${grouped ? "message-grouped" : ""} ${open ? "message-menu-open" : ""} ${checked ? "is-selected" : ""} ${flash ? "message-flash" : ""}`.replace(/\s+/g, " ").trim()}>
      <input type="checkbox" className="message-select-box" checked={checked} onChange={() => getUi().toggleSelected(m.id)} onClick={(e) => e.stopPropagation()} aria-label={`Select message from ${m.sender}`} tabIndex={selecting ? 0 : -1} />
      <span className={`avatar small ${color}`} aria-hidden="true">{m.photo ? <img src={m.photo} alt="" /> : initials(m.sender)}</span>
      <div className="message-content" ref={swipeRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { clearTimer(); press.current.mode = ""; reset(true); }}>
        <div className="message-meta"><strong>{m.sender}</strong><time>{m.time}</time></div>
        {!unsent && m.forwardedFrom && <span className="message-forwarded">↪ Forwarded</span>}
        {!unsent && m.replyTo && (
          <a className="message-quote" href={`/chats/${encodeURIComponent(m.channel)}/${encodeURIComponent(m.replyTo.id)}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onQuote(m.channel, m.replyTo.id); }}>
            <strong>{m.replyTo.sender}</strong><span>{parentUnsent ? "Message was unsent" : m.replyTo.body}</span>
          </a>
        )}
        <div className={`message-bubble ${unsent ? "message-tombstone" : ""}`} dir="auto" onContextMenu={onContext}>
          {unsent ? "You unsent this message." : <>
            {chatImage(m.image) && <a className="message-photo" href={m.image} download="nox-photo" onClick={(e) => e.stopPropagation()}><img src={m.image} alt={`Photo from ${m.sender}`} /></a>}
            {chatImage(m.image) && m.body === PHOTO_TEXT ? null : <MessageText text={m.body} query={query} projectDocs={projectDocs} mentionOpts={mentionOpts} />}
            {youtubeId(m.body) && <YouTube id={youtubeId(m.body)} />}
          </>}
        </div>
        <div className="message-footnotes">
          {m.starredByYou && !unsent && <span title="Starred message" aria-label="Starred message">★</span>}
          {m.pinnedByYou && !unsent && <span title="Pinned for you" aria-label="Pinned for you">⚑</span>}
          {m.editedAt && !unsent && <span className="message-edited">edited</span>}
          {own && <Receipt m={m} />}
        </div>
        {reactions.length > 0 && (
          <div className="message-reactions" aria-label="Reactions">
            {reactions.map((r) => (
              <button key={r.emoji} type="button" className={`message-reaction ${r.mine ? "is-mine" : ""}`} data-chat-action="reaction" data-message-id={m.id} data-emoji={r.emoji} aria-pressed={r.mine}
                aria-label={`${r.label}: ${r.n} ${r.n === 1 ? "reaction" : "reactions"}`} onClick={(e) => { e.stopPropagation(); reactTo(m.id, r.emoji); }}>
                <span aria-hidden="true">{r.emoji}</span><span>{r.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="message-more-button" data-chat-action="menu" data-message-id={m.id} aria-label="More message actions" aria-haspopup="menu" aria-expanded={open && !picker} aria-controls={`message-options-${m.id}`} title="Message actions" onClick={(e) => { e.stopPropagation(); toggleMenu(e); }}><Icon name="more" /></button>
      <div className="message-actions" id={`message-menu-${m.id}`} role="toolbar" aria-label="Message actions" hidden={unsent}>
        <button type="button" data-chat-action="react" data-message-id={m.id} aria-label="Add reaction" title="Add reaction" onClick={(e) => { e.stopPropagation(); openPicker(e); }}>☺</button>
        <button type="button" data-chat-action="reply" data-message-id={m.id} aria-label="Reply to message" title="Reply" onClick={(e) => { e.stopPropagation(); getUi().setReply(m.channel, m.id); }}><Icon name="undo" /></button>
        <button type="button" data-chat-action="copy" data-message-id={m.id} aria-label="Copy message link" title="Copy link" onClick={(e) => { e.stopPropagation(); copyLink(); }}><Icon name="link" /></button>
        {own && <button type="button" data-chat-action="edit" data-message-id={m.id} aria-label="Edit message" title="Edit message" onClick={(e) => { e.stopPropagation(); getUi().setEdit(m.channel, m.id); }}>Edit</button>}
      </div>
      {open && !picker && <Options m={m} menu={menu} />}
      {picker && (
        <div className="reaction-picker" role="menu" aria-label="Choose a reaction">
          {REACTIONS.map(([emoji, label], i) => <button key={emoji} type="button" role="menuitem" tabIndex={i ? -1 : 0} data-chat-action="reaction" data-message-id={m.id} data-emoji={emoji} aria-label={`React with ${label}`} title={label}
            onClick={(e) => { e.stopPropagation(); getUi().closeMenu(); reactTo(m.id, emoji); }}>{emoji}</button>)}
        </div>
      )}
    </article>
  );
}
export default memo(MessageRow, (a, b) => a.sig === b.sig && a.grouped === b.grouped && a.parentUnsent === b.parentUnsent && a.query === b.query && a.flash === b.flash && a.onQuote === b.onQuote && a.projectDocs === b.projectDocs && a.mentionOpts === b.mentionOpts);
