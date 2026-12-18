import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import MessageRow from "./MessageRow.jsx";
import Icon from "../../components/chats/Icon.jsx";
import { useChatUi } from "./store.js";
import { markRead } from "./actions.js";
import { WINDOW_LIMIT, WINDOW_STEP, windowStart, messageSig } from "./logic.js";

/** Scrollable log of messages; windowed above 200 and pinned to the newest message unless the user scrolled up. */
function MessageList({ channel, messages, allMessages, query, focusId, onQuote, projectDocs, mentionOpts }) {
  const scroller = useRef(null), pinned = useRef(true), prevHeight = useRef(0);
  const [extra, setExtra] = useState(0), [away, setAway] = useState(false), [flash, setFlash] = useState(null);
  const selecting = useChatUi((s) => s.selecting);
  useEffect(() => { setExtra(0); pinned.current = true; setAway(false); }, [channel]);
  const start = windowStart(messages.length, WINDOW_LIMIT + extra);
  const shown = useMemo(() => messages.slice(start), [messages, start]);
  const byId = useMemo(() => new Map(allMessages.map((m) => [m.id, m])), [allMessages]);
  const last = messages.at(-1);

  useLayoutEffect(() => { // keep the newest message in view unless the user scrolled up
    const el = scroller.current; if (!el) return;
    if (prevHeight.current && el.scrollHeight > prevHeight.current && !pinned.current && extraGrew.current) { el.scrollTop += el.scrollHeight - prevHeight.current; }
    extraGrew.current = false; prevHeight.current = 0;
    if (pinned.current || last?.sender === "You") { el.scrollTop = el.scrollHeight; pinned.current = true; setAway(false); }
  }, [channel, last?.id, messages.length, extra]); // eslint-disable-line react-hooks/exhaustive-deps
  const extraGrew = useRef(false);
  const onScroll = useCallback((e) => {
    const el = e.currentTarget, near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (near !== pinned.current) { pinned.current = near; setAway(!near); }
  }, []);
  const earlier = () => { prevHeight.current = scroller.current.scrollHeight; extraGrew.current = true; pinned.current = false; setExtra((x) => x + WINDOW_STEP); };
  const toBottom = () => { const el = scroller.current; el.scrollTo({ top: el.scrollHeight }); pinned.current = true; setAway(false); };

  useEffect(() => { // read receipts: mark incoming messages read once half visible
    const root = scroller.current; if (!root || typeof IntersectionObserver === "undefined") return;
    const seen = new Set(); let t;
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) { const id = en.target.dataset.messageId; if (en.isIntersecting) seen.add(id); else seen.delete(id); }
      clearTimeout(t); t = setTimeout(() => { if (!document.hidden && seen.size) markRead([...seen]); }, 300);
    }, { root, threshold: 0.5 });
    root.querySelectorAll("article[data-message-id]").forEach((n) => io.observe(n));
    return () => { clearTimeout(t); io.disconnect(); };
  }, [channel, start, messages.length]);

  useEffect(() => { // jump to a linked / quoted message
    if (!focusId) return;
    if (!shown.some((m) => m.id === focusId)) { const i = messages.findIndex((m) => m.id === focusId); if (i >= 0) setExtra(messages.length - i - WINDOW_LIMIT + 1); return; }
    const el = document.getElementById(`message-${focusId}`); if (!el) return;
    pinned.current = false; el.scrollIntoView({ block: "center" }); setFlash(focusId);
    const t = setTimeout(() => setFlash(null), 1600); return () => clearTimeout(t);
  }, [focusId, shown, messages]);

  return (
    <div className="chat-scroll-wrap">
      <div className="message-scroll" id="message-scroll" ref={scroller} onScroll={onScroll}>
        <div className={`message-history ${selecting ? "is-selecting" : ""}`} role="log" aria-live={selecting ? "off" : "polite"} aria-relevant="additions" aria-label="Messages">
          <div className="date-divider"><span>Conversation history</span></div>
          {start > 0 && <button type="button" className="button secondary chat-earlier" onClick={earlier}>Show earlier messages ({start})</button>}
          {shown.map((m, i) => {
            const prev = shown[i - 1], parent = m.replyTo ? byId.get(m.replyTo.id) : null;
            return <MessageRow key={m.id} message={m} sig={messageSig(m)} grouped={!!prev && !m.replyTo && prev.sender === m.sender && prev.time === m.time} parentUnsent={!!parent?.unsentAt} query={query} flash={flash === m.id} onQuote={onQuote} projectDocs={projectDocs} mentionOpts={mentionOpts} />;
          })}
        </div>
      </div>
      {away && <button type="button" className="button primary chat-jump-latest" onClick={toBottom}>Latest</button>}
    </div>
  );
}
export default memo(MessageList);
