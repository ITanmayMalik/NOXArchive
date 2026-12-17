import { Icon as Glyph } from "../../components/shell/ShellParts.jsx";
import { memo } from "react";
import Icon, { ProjectGlyph, initials } from "../../components/chats/Icon.jsx";
import { useChatUi } from "./store.js";
import { selectionLabel } from "./logic.js";

/** Legacy thread header. Props are primitives and handlers stable, so it never re-renders when menus open. */
export const ThreadHeader = memo(function ThreadHeader({ id, name, subtitle, direct, color, glyph, photo, starred, onBack, onInfo, onSearch, onStar }) {
  if (!id) return (
    <header className="thread-header">
      <button className="icon-button mobile-back" data-action="chat-back" aria-label="Back to conversations" onClick={onBack}><Glyph name="chevron-left" /></button>
      <div className="thread-identity"><h2 className="thread-title">{name}</h2></div>
    </header>
  );
  return (
    <header className="thread-header">
      <button className="icon-button mobile-back" data-action="chat-back" aria-label="Back to conversations" onClick={onBack}><Glyph name="chevron-left" /></button>
      {direct ? <span className={`avatar thread-avatar ${color || "violet"}`} aria-hidden="true">{initials(name)}</span> : <span className="thread-project-icon"><ProjectGlyph glyph={glyph} color={color} photo={photo} /></span>}
      <div className="thread-identity"><h2 className="thread-title"><button className="thread-title-button" data-action="chat-info" data-id={id} aria-label={`${name}, conversation details`} onClick={onInfo}><span className="thread-title-text">{name}</span></button></h2><p>{subtitle}</p></div>
      <button type="button" className="icon-button" data-message-action="search" aria-label="Search messages" title="Search messages" onClick={onSearch}><Icon name="search" /></button>
      <button className="item-star" data-action="toggle-star" data-kind="chat" data-id={id} aria-label={`${starred ? "Unstar" : "Star"} chat`} aria-pressed={starred} title="Star chat" onClick={onStar}><Icon name="star" /></button>
      <button className="icon-button thread-details" data-action="chat-info" aria-label="More conversation details" title="Conversation details" onClick={onInfo}><Icon name="more" /></button>
    </header>
  );
});

/** "N selected - Delete - Cancel" bar; owns its own store subscription. */
export function SelectionBar() {
  const selecting = useChatUi((s) => s.selecting), n = useChatUi((s) => s.selected.length);
  if (!selecting) return null;
  const { openDialog, cancelSelect } = useChatUi.getState();
  return (
    <div className="chat-selection-bar" role="toolbar" aria-label="Selected messages">
      <strong role="status">{selectionLabel(n)}</strong>
      <button type="button" className="button primary" disabled={!n} onClick={() => openDialog({ type: "delete", ids: useChatUi.getState().selected })}>Delete</button>
      <button type="button" className="button secondary" onClick={cancelSelect}>Cancel</button>
    </div>
  );
}
