import { memo, useLayoutEffect, useRef } from "react";
import Icon, { ProjectGlyph, initials } from "../../components/chats/Icon.jsx";

const Row = memo(function Row({ id, name, preview, time, unread, selected, direct, color, glyph, photo, onOpen }) {
  return (
    <button className={`conversation ${direct ? "direct-row" : "channel-row"} ${selected ? "selected" : ""}`} data-action="open-chat" data-id={id} aria-pressed={selected} onClick={() => onOpen(id)}>
      {direct ? <span className={`avatar ${color || "violet"}`} aria-hidden="true">{initials(name)}</span> : <span className="conversation-project-icon"><ProjectGlyph glyph={glyph} color={color} photo={photo} /></span>}
      <span className="conversation-copy"><strong>{name}</strong><small>{preview}</small></span>
      <span className="conversation-time">{time}{unread > 0 && <span className="conversation-unread" aria-label={`${unread} unread messages on this device`}>{unread}</span>}</span>
    </button>
  );
});

/** Group/Direct tabs with the legacy sliding indicator (--ind-x / --ind-w). Props are primitives so it never re-renders for menus. */
export const Tabs = memo(function Tabs({ tab, onTab }) {
  const ref = useRef(null), first = useRef(true);
  useLayoutEffect(() => {
    const bar = ref.current, measure = () => {
      const a = bar.querySelector('[aria-selected="true"]'); if (!a) return;
      const b = bar.getBoundingClientRect(), r = a.getBoundingClientRect();
      if (first.current) { bar.classList.add("no-ind-anim"); }
      bar.style.setProperty("--ind-x", `${r.left - b.left + bar.scrollLeft}px`); bar.style.setProperty("--ind-w", `${r.width}px`);
      if (first.current) { void bar.offsetWidth; bar.classList.remove("no-ind-anim"); first.current = false; }
    };
    measure(); addEventListener("resize", measure); return () => removeEventListener("resize", measure);
  }, [tab]);
  const key = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onTab(tab === "direct" ? "project" : "direct"); requestAnimationFrame(() => ref.current?.querySelector('[aria-selected="true"]')?.focus()); } };
  const direct = tab === "direct";
  return (
    <div className="chat-tabs has-indicator" role="tablist" aria-label="Conversation type" ref={ref} onKeyDown={key}>
      <button role="tab" id="project-chat-tab" aria-controls="chat-conversation-panel" tabIndex={direct ? -1 : 0} aria-selected={!direct} data-action="chat-tab" data-id="project" className={!direct ? "selected" : ""} onClick={() => onTab("project")}>Group chats</button>
      <button role="tab" id="direct-chat-tab" aria-controls="chat-conversation-panel" tabIndex={direct ? 0 : -1} aria-selected={direct} data-action="chat-tab" data-id="direct" className={direct ? "selected" : ""} onClick={() => onTab("direct")}>Direct Messages</button>
    </div>
  );
});

export default memo(function Directory({ tab, onTab, query, onQuery, rows, count, empty, onOpen, onNew }) {
  return (
    <aside className="chat-directory" id="chat-directory" aria-label="Conversations">
      <header className="chat-directory-heading"><h2>Chats</h2>
        <button className="icon-button chat-new-message" data-action="new-message" aria-label="New message" title="New message" onClick={onNew}><Icon name="plus" /></button>
      </header>
      <Tabs tab={tab} onTab={onTab} />
      <label className="search-field chat-search"><Icon name="search" /><input id="chat-search" type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Find a conversation" aria-label="Search conversations" /></label>
      <div className="chat-section-heading"><span>{query ? "Search results" : "Conversations"}</span><span>{count}</span></div>
      <div className="conversation-list" id="chat-conversation-panel" role="tabpanel" aria-labelledby={tab === "direct" ? "direct-chat-tab" : "project-chat-tab"}>
        {rows.map((r) => <Row key={r.id} {...r} direct={tab === "direct"} onOpen={onOpen} />)}
        {!rows.length && <div className="empty-small">{empty}</div>}
      </div>
    </aside>
  );
});
