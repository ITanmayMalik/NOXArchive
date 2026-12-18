import { memo, useRef } from "react";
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

/** Group/Direct tabs. The sliding highlight comes from core/selectionMotion.js, as on every other tab bar. */
export const Tabs = memo(function Tabs({ tab, onTab, canGroups = true }) {
  const ref = useRef(null);
  const key = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onTab(tab === "direct" ? "project" : "direct"); requestAnimationFrame(() => ref.current?.querySelector('[aria-selected="true"]')?.focus()); } };
  const direct = tab === "direct";
  return (
    <div className="chat-tabs" role="tablist" aria-label="Conversation type" ref={ref} onKeyDown={key}>
      <button role="tab" id="project-chat-tab" aria-controls="chat-conversation-panel" tabIndex={direct ? -1 : 0} aria-selected={!direct} data-action="chat-tab" data-id="project" className={!direct ? "selected" : ""} onClick={() => onTab("project")}>{canGroups ? "Group chats" : "Project chats"}</button>
      <button role="tab" id="direct-chat-tab" aria-controls="chat-conversation-panel" tabIndex={direct ? 0 : -1} aria-selected={direct} data-action="chat-tab" data-id="direct" className={direct ? "selected" : ""} onClick={() => onTab("direct")}>Direct Messages</button>
    </div>
  );
});

export default memo(function Directory({ tab, onTab, query, onQuery, rows, count, empty, canDirect = true, canGroups = true, onOpen, onNew }) {
  const canStartSocial = canDirect || canGroups;
  return (
    <aside className="chat-directory" id="chat-directory" aria-label="Conversations">
      <header className="chat-directory-heading"><h2>Chats</h2>
        <button className="icon-button chat-new-message" data-action="new-message" disabled={!canStartSocial} aria-label={canStartSocial ? "New message" : "Direct messages and groups require Premium or above"} title={canStartSocial ? "New message" : "Direct messages and standalone group chats require Premium or above"} onClick={onNew}><Icon name="plus" /></button>
      </header>
      <Tabs tab={tab} onTab={onTab} canGroups={canGroups} />
      <label className="search-field chat-search"><Icon name="search" /><input id="chat-search" type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Find a conversation" aria-label="Search conversations" /></label>
      <div className="chat-section-heading"><span>{query ? "Search results" : "Conversations"}</span><span>{count}</span></div>
      <div className="conversation-list" id="chat-conversation-panel" role="tabpanel" aria-labelledby={tab === "direct" ? "direct-chat-tab" : "project-chat-tab"}>
        {rows.map((r) => <Row key={r.id} {...r} direct={tab === "direct"} onOpen={onOpen} />)}
        {!rows.length && <div className="empty-small">{empty}</div>}
      </div>
    </aside>
  );
});
