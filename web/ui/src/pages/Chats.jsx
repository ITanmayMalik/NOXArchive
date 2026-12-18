import Locked from "./chats/Locked.jsx";
import { audience } from "../components/welcome/plan.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useWorkspace, update } from "../core/workspace.js";
import { conversationMessages } from "../../../dist/features/message-data.js";
import { currentPlan } from "../../../dist/features/plans.js";
import { signedInAccount } from "../../../dist/features/cloud/account-session.js";
import { canPerform } from "../../../dist/features/project-roles.js";
import { toggledShortcutRecords } from "../../../dist/features/workspace-shortcuts.js";
import { bindResizablePanels } from "../../../dist/features/resizable-panels.js";
import { bindVoiceTyping } from "../../../dist/features/voice-typing.js";
import Icon from "../components/chats/Icon.jsx";
import Directory from "./chats/Directory.jsx";
import { ThreadHeader, SelectionBar } from "./chats/ThreadHeader.jsx";
import MessageList from "./chats/MessageList.jsx";
import Composer from "./chats/Composer.jsx";
import DialogHost from "./chats/Dialogs.jsx";
import { useChatUi } from "./chats/store.js";
import { mentionMembers, projectDocRefs, pruneSelection, selfMentionNames } from "./chats/logic.js";
import "./chats/chats.css";

const none = [];
/** Chats page: conversation directory, thread, composer and search, using the legacy markup and classes. */
function ChatScreen() {
  const [pathChId, pathMsgId] = (useParams()["*"] || "").split("/").map((p) => (p ? decodeURIComponent(p) : ""));
  const [searchParams] = useSearchParams();
  const chId = pathChId || searchParams.get("channel") || "";
  const msgId = pathMsgId || searchParams.get("msg") || "";
  const nav = useNavigate();
  const workspace = useWorkspace();
  const projects = workspace.projects, groups = workspace.groupChats || none, notes = workspace.notes || none;
  const directs = workspace.directs, messages = workspace.messages, starredList = workspace.starred || none;
  const [tabPick, setTabPick] = useState(null), [query, setQuery] = useState(""), [searchOpen, setSearchOpen] = useState(false), [msgQuery, setMsgQuery] = useState("");
  const notice = useChatUi((s) => s.notice);
  const plan = currentPlan();
  const signedIn = signedInAccount();

  const isDirect = (id) => directs.some((d) => d.id === id);
  const known = chId && ([...projects, ...groups].some((c) => c.id === chId) || isDirect(chId));
  const tab = known ? (isDirect(chId) ? "direct" : "project") : tabPick || "project";
  const channels = tab === "direct" ? (plan.directMessages ? directs : none) : [...(plan.standaloneGroups ? groups : none), ...projects];
  const active = channels.find((c) => c.id === chId) || channels[0];
  const activeId = active?.id;

  const rows = useMemo(() => channels.filter((c) => c.name.toLowerCase().includes(query.toLowerCase())).map((c) => {
    const vis = conversationMessages({ messages }, c.id), last = vis.at(-1);
    return { id: c.id, name: c.name, preview: last?.unsentAt ? "Message was unsent" : last?.body || "No messages yet", time: last?.time || "",
      unread: vis.filter((m) => m.sender !== "You" && !m.localReadAt && !m.unsentAt).length, selected: c.id === activeId, color: c.color, glyph: c.icon, photo: c.iconPhoto };
  }), [channels, messages, query, activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => (activeId ? conversationMessages({ messages }, activeId) : none), [messages, activeId]);
  const shown = useMemo(() => (msgQuery ? conversationMessages({ messages }, activeId, msgQuery) : all), [all, msgQuery, messages, activeId]);
  const starred = starredList.some((i) => i.kind === "chat" && i.id === activeId);

  useEffect(() => { const r = bindResizablePanels(), v = bindVoiceTyping({ onNotice: (t) => useChatUi.getState().announce(t) }); return () => { r.cleanup(); v(); }; }, []);
  const showThread = !!chId && !!known;
  useEffect(() => { document.body.classList.toggle("active-mobile-thread", showThread); return () => document.body.classList.remove("active-mobile-thread"); }, [showThread]);
  useEffect(() => { useChatUi.getState().cancelSelect(); useChatUi.getState().closeMenu(); setSearchOpen(false); setMsgQuery(""); }, [activeId]);
  useEffect(() => { const { selected, selecting } = useChatUi.getState(); if (selecting) { const next = pruneSelection(selected, all); if (next.length !== selected.length) useChatUi.setState({ selected: next }); } }, [all]);
  useEffect(() => {
    const k = (e) => {
      const st = useChatUi.getState();
      if (e.key === "Escape" && st.selecting && !st.menu && !st.dialog && !document.querySelector("#modal[open]")) st.cancelSelect();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && activeId && !document.querySelector("#modal[open]")) { e.preventDefault(); setSearchOpen(true); }
    };
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [activeId]);

  // Cloud chat subscribes to whichever conversation is on screen, so tell it when that changes.
  useEffect(() => {
    const changed = () => window.dispatchEvent(new CustomEvent("nox-chat-view"));
    changed(); return changed;
  }, [activeId]);

  const open = useCallback((id) => nav(`/chats/${encodeURIComponent(id)}`), [nav]);
  const onTab = useCallback((t) => { setTabPick(t); setQuery(""); if (chId) nav("/chats"); }, [chId, nav]);
  const back = useCallback(() => nav("/chats"), [nav]);
  const quote = useCallback((ch, id) => nav(`/chats/${encodeURIComponent(ch)}/${encodeURIComponent(id)}`), [nav]);
  const info = useCallback(() => useChatUi.getState().openDialog({ type: "details", id: activeId }), [activeId]);
  const toggleSearch = useCallback(() => setSearchOpen((v) => !v), []);
  const newMsg = useCallback(() => useChatUi.getState().openDialog({ type: "new" }), []);
  const star = useCallback(() => update((s) => { const n = toggledShortcutRecords(s, "chat", activeId); if (n) s.starred = n.records; }), [activeId]);

  const direct = tab === "direct";
  const isProjectChat = !direct && !!active && projects.some((p) => p.id === active.id && !p.cloudChatOnly);
  const selfName = workspace.profile?.displayName || signedIn?.username || "You";
  const paidPlan = (plan.priceCents || 0) > 0;
  const canMentionEveryone = isProjectChat && !!signedIn && paidPlan && (canPerform(active, selfName, "mentionEveryone") || canPerform(active, "You", "mentionEveryone"));
  const projectDocs = useMemo(() => (isProjectChat ? projectDocRefs(notes, activeId) : none), [isProjectChat, notes, activeId]);
  const mentionPeople = useMemo(() => (activeId ? mentionMembers(workspace, activeId, { canEveryone: canMentionEveryone, selfName }) : none), [workspace, activeId, canMentionEveryone, selfName]);
  const selfNames = useMemo(() => selfMentionNames(workspace, signedIn), [workspace, signedIn]);
  const mentionOpts = useMemo(() => ({ mentionPeople, selfNames, allowEveryone: isProjectChat && paidPlan }), [mentionPeople, selfNames, isProjectChat, paidPlan]);
  const presenceLabel = !signedIn ? "Local only" : (typeof navigator !== "undefined" && navigator.onLine === false ? "Offline" : "Synced live");
  const subtitle = direct ? `Direct message · ${presenceLabel}` : `${active?.kind === "group" ? "Group chat" : "Project chat"} · ${active?.members?.length || 1} members · ${presenceLabel}`;
  const closeSearch = () => { setSearchOpen(false); setMsgQuery(""); };
  return (
    <>
      <h1 className="sr-only">Chats</h1>
      <section className={`chat-layout ${showThread ? "show-thread" : ""}`}>
        <Directory tab={tab} onTab={onTab} query={query} onQuery={setQuery} rows={rows} count={rows.length} canDirect={plan.directMessages} canGroups={plan.standaloneGroups} onOpen={open} onNew={newMsg}
          empty={direct && !plan.directMessages ? "Direct messages require Premium, Business, or Unlimited Solo." : "No matching conversations."} />
        <div className="panel-resizer conversation-resizer" data-resize-panel="conversations" role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Resize conversation sidebar" aria-controls="chat-directory" aria-valuemin="220" aria-valuemax="420" aria-valuenow="300" title="Drag to resize · Arrow keys to adjust · Double-click to reset"></div>
        <section className="chat-thread" aria-label={active?.name || "Conversation"}>
          <ThreadHeader id={activeId || ""} name={active?.name || "Select a conversation"} subtitle={subtitle} direct={direct} color={active?.color} glyph={active?.icon} photo={active?.iconPhoto} starred={starred}
            onBack={back} onInfo={info} onSearch={toggleSearch} onStar={star} />
          {searchOpen && (
            <div className="message-search-tools"><label><span className="sr-only">Search messages in this chat</span>
              <input id="message-search" type="search" maxLength={120} autoFocus value={msgQuery} onChange={(e) => setMsgQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), closeSearch())} placeholder="Search messages in this chat" /></label>
              <button type="button" className="icon-button" data-message-action="clear-search" aria-label="Close message search" onClick={closeSearch}><Icon name="close" /></button>
              <span className="message-search-count" role="status">{shown.length} {shown.length === 1 ? "message" : "messages"}</span></div>
          )}
          <SelectionBar />
          {shown.length ? <MessageList channel={activeId} messages={shown} allMessages={all} query={msgQuery} focusId={msgId} onQuote={quote} projectDocs={projectDocs} mentionOpts={mentionOpts} /> : (
            <div className="message-scroll" id="message-scroll"><div className="message-history"><div className="date-divider"><span>No messages yet</span></div>
              {msgQuery ? <div className="chat-empty"><h3>No matching messages</h3><p>Try another search or filter.</p><button type="button" className="button secondary" onClick={closeSearch}>Clear filters</button></div>
                : <div className="chat-empty"><Icon name="chats" /><h3>{active ? "Start the conversation" : "Choose a conversation"}</h3><p>{active ? "Share an update, ask a question, or say hello." : "Open a project chat or start a direct message."}</p>
                  <button type="button" className="button primary" onClick={() => (active ? document.getElementById("message-body")?.focus() : newMsg())}>{active ? "Write a message" : "New message"}</button></div>}</div></div>
          )}
          {active ? <Composer key={activeId} channel={activeId} name={active.name} direct={direct} projectDocs={projectDocs} mentionPeople={mentionPeople} canMentionEveryone={canMentionEveryone} /> : null}
        </section>
      </section>
      <p role="status" aria-live="polite" className="sr-only">{notice}</p>
      <DialogHost />
    </>
  );
}

/** Chats are a paid feature (the demo stays unlocked). */
export default function Chats() {
  useWorkspace((w) => w.messages); // re-check when signing in or out replaces the workspace
  const who = audience();
  return who === "guest" ? <Locked /> : <ChatScreen />;
}
