import { memo, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../../components/chats/Icon.jsx";
import FileIcon from "../../components/docs/FileIcon.jsx";
import { useWorkspace, getWorkspace } from "../../core/workspace.js";
import { voiceSupported } from "../../../../dist/features/voice-typing.js";
import { useChatUi, drafts } from "./store.js";
import { sendMessage, editMessage } from "./actions.js";
import { MAX_LENGTH, atMentionQuery, docMentionQuery, filterMentions, filterProjectDocs, hasEveryoneMention } from "./logic.js";
import { compressImage, IMAGE_ACCEPT } from "../docs/image-compress.js";
import { CHAT_IMAGE_LIMIT } from "../../../../dist/features/chat-image.js";

/** Legacy composer for one conversation (keyed by channel so drafts never leak between chats). */
export default memo(function Composer({ channel, name, direct, projectDocs = [], mentionPeople = [], canMentionEveryone = false }) {
  const reply = useChatUi((s) => s.replyIds[channel]), editId = useChatUi((s) => s.editIds[channel]);
  const target = useWorkspace((s) => s.messages.find((m) => m.id === (editId || reply) && m.channel === channel && !m.unsentAt && !m.hiddenForYou));
  const editing = !!(editId && target && target.sender === "You"), replying = !!(reply && target && !editing);
  const [text, setText] = useState(drafts[channel] || ""), ref = useRef(null), before = useRef("");
  const [cursor, setCursor] = useState((drafts[channel] || "").length), [menuIndex, setMenuIndex] = useState(0), [dismissedAt, setDismissedAt] = useState(-1);
  const [confirmEveryone, setConfirmEveryone] = useState(false);
  const [image, setImage] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false), picker = useRef(null);
  const attach = async (file) => {
    if (!file) return;
    setProblem(""); setBusy(true);
    try { setImage(await compressImage(file, CHAT_IMAGE_LIMIT)); ref.current?.focus(); }
    catch (error) { setProblem(error.message); }
    finally { setBusy(false); }
  };
  const set = (v, pos = v.length) => { setText(v); setCursor(pos); setConfirmEveryone(false); if (!editing) drafts[channel] = v; };
  const clear = () => useChatUi.setState((s) => ({ replyIds: { ...s.replyIds, [channel]: null }, editIds: { ...s.editIds, [channel]: null } }));
  const atQuery = useMemo(() => (mentionPeople.length ? atMentionQuery(text, cursor) : null), [mentionPeople.length, text, cursor]);
  const docQuery = useMemo(() => (projectDocs.length ? docMentionQuery(text, cursor) : null), [projectDocs.length, text, cursor]);
  const activeQuery = atQuery && (!docQuery || atQuery.start >= docQuery.start) ? { kind: "person", ...atQuery } : docQuery ? { kind: "doc", ...docQuery } : null;
  const suggestions = useMemo(() => {
    if (!activeQuery) return [];
    return activeQuery.kind === "person"
      ? filterMentions(mentionPeople, activeQuery.query).map((m) => ({ ...m, _kind: "person" }))
      : filterProjectDocs(projectDocs, activeQuery.query).map((d) => ({ ...d, _kind: "doc" }));
  }, [activeQuery, mentionPeople, projectDocs]);
  const mentionOpen = !!activeQuery && suggestions.length > 0 && dismissedAt !== activeQuery.start;
  const activeOption = mentionOpen ? Math.min(menuIndex, suggestions.length - 1) : 0;
  useEffect(() => { setMenuIndex(0); if (!activeQuery && dismissedAt !== -1) setDismissedAt(-1); }, [activeQuery?.start, activeQuery?.query]); // eslint-disable-line react-hooks/exhaustive-deps
  const applySuggestion = (item) => {
    if (!activeQuery) return;
    let inserted = "";
    if (item._kind === "person") {
      inserted = `@${item.handle || item.name} `;
    } else {
      const dupes = projectDocs.filter((d) => d.title.toLowerCase() === item.title.toLowerCase()).length;
      inserted = `#${dupes > 1 && item.folder ? `${item.folder}/` : ""}${item.title} `;
    }
    const nextText = `${text.slice(0, activeQuery.start)}${inserted}${text.slice(activeQuery.end)}`;
    const nextPos = activeQuery.start + inserted.length;
    setDismissedAt(-1);
    set(nextText, nextPos);
    requestAnimationFrame(() => { ref.current?.focus({ preventScroll: true }); ref.current?.setSelectionRange(nextPos, nextPos); });
  };
  useEffect(() => {
    if (editing) { before.current = drafts[channel] || ""; setText(target.body); }
    if (editing || replying) { const el = ref.current; el?.focus({ preventScroll: true }); }
  }, [editId, reply]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sent = (e) => { if (e.detail === channel) { setText(""); setImage(""); setConfirmEveryone(false); } };
    const edited = (e) => { if (e.detail === channel) setText(before.current); };
    window.addEventListener("nox-chat-sent", sent); window.addEventListener("nox-chat-edited", edited);
    return () => { window.removeEventListener("nox-chat-sent", sent); window.removeEventListener("nox-chat-edited", edited); };
  }, [channel]);
  useEffect(() => { const el = ref.current; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 140)}px`; }, [text]);
  const cancel = () => { if (editing) setText(before.current); clear(); setConfirmEveryone(false); ref.current?.focus(); };
  const doSubmit = () => {
    const t = text.trim();
    if (editing) { editMessage(editId, t); setText(before.current); } else { sendMessage(channel, t, replying ? target : null, image); setText(""); setImage(""); drafts[channel] = ""; }
    setConfirmEveryone(false);
    clear(); ref.current?.focus();
  };
  const submit = (e) => {
    e?.preventDefault(); const t = text.trim(); if (busy || (!t && !(image && !editing))) return;
    if (!editing && canMentionEveryone && hasEveryoneMention(t) && !confirmEveryone) {
      setConfirmEveryone(true);
      return;
    }
    doSubmit();
  };
  const key = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (mentionOpen) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMenuIndex((activeOption + 1) % suggestions.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMenuIndex((activeOption - 1 + suggestions.length) % suggestions.length); return; }
      if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") { e.preventDefault(); applySuggestion(suggestions[activeOption]); return; }
      if (e.key === "Escape") { e.preventDefault(); setDismissedAt(activeQuery.start); return; }
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ref.current.form.requestSubmit(); }
    else if (e.key === "Escape" && (editing || replying)) { e.preventDefault(); cancel(); }
    else if (e.key === "ArrowUp" && !text && !editing) {
      const last = getWorkspace().messages.filter((m) => m.channel === channel && m.sender === "You" && !m.unsentAt && !m.hiddenForYou).at(-1);
      if (last) { e.preventDefault(); useChatUi.getState().setEdit(channel, last.id); }
    }
  };
  return (
    <form className="composer" id="message-form" onSubmit={submit}>
      {mentionOpen && (
        <div className="chat-mention-menu" role="listbox" aria-label={activeQuery.kind === "person" ? "Mention teammate" : "Link project document"}>
          <div className="chat-mention-head">{activeQuery.kind === "person" ? "Mention teammate" : "Project documents & sheets"}</div>
          {suggestions.map((item, i) => (
            <button key={item.id} type="button" role="option" aria-selected={i === activeOption}
              className={`chat-mention-option${i === activeOption ? " is-active" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applySuggestion(item)}>
              {item._kind === "person"
                ? <><span className="chat-mention-badge" aria-hidden="true">@</span><strong>{item.isEveryone ? "@everyone" : item.name}</strong><small>{item.isEveryone ? "Notify whole project" : item.handle ? `@${item.handle}` : "Member"}</small></>
                : <><FileIcon kind={item.kind} /><strong>{item.title}</strong>{item.folder ? <small>{item.folder}</small> : null}</>}
            </button>
          ))}
        </div>
      )}
      {confirmEveryone && (
        <div className="chat-everyone-confirm" role="alert">
          <span><strong>Notify @everyone?</strong> Every member in this project will receive a mention alert.</span>
          <div className="chat-everyone-actions">
            <button type="button" className="button secondary" onClick={() => setConfirmEveryone(false)}>Cancel</button>
            <button type="button" className="button primary" onClick={doSubmit}>Send to everyone</button>
          </div>
        </div>
      )}
      {target && (editing || replying) && (
        <div className={`composer-context ${editing ? "is-editing" : ""}`}>
          <div><strong>{editing ? "Editing your message" : `Replying to ${target.sender}`}</strong><span>{target.body.slice(0, 160)}</span></div>
          <button type="button" data-chat-action={editing ? "cancel-edit" : "cancel-reply"} aria-label={editing ? "Cancel editing" : "Cancel reply"} title="Cancel" onClick={cancel}><Icon name="close" /></button>
        </div>
      )}
      {(image || problem || busy) && !editing && (
        <div className="composer-photo" role="status">
          {image ? <><img src={image} alt="Photo to send" /><button type="button" className="button secondary" onClick={() => setImage("")}>Remove photo</button></> : <span>{busy ? "Preparing photo…" : problem}</span>}
        </div>
      )}
      <input ref={picker} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => { attach(e.target.files[0]); e.target.value = ""; }} />
      <input type="hidden" name="image" value={editing ? "" : image} />
      {!editing && <button type="button" className="photo-button" aria-label="Add a photo" title="Add a photo" onClick={() => picker.current.click()}><Icon name="image" /></button>}
      <label className="sr-only" htmlFor="message-body">Message {name}</label>
      <textarea id="message-body" ref={ref} rows={1} aria-keyshortcuts="Control+Enter Meta+Enter" maxLength={MAX_LENGTH} required={!image} value={text}
        onPaste={(e) => { const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/")); if (file && !editing) { e.preventDefault(); attach(file); } }}
        onChange={(e) => { setDismissedAt(-1); set(e.target.value, e.target.selectionStart ?? e.target.value.length); }}
        onClick={(e) => setCursor(e.currentTarget.selectionStart ?? text.length)}
        onKeyUp={(e) => setCursor(e.currentTarget.selectionStart ?? text.length)}
        onKeyDown={key}
        placeholder={direct ? `Message ${name}` : "Write a message…"} />
      <div className="composer-bottom"><span>Plain text{mentionPeople.length > 0 ? " · @ to mention" : ""}{projectDocs.length > 0 ? " · # or / to link project docs" : ""} · Ctrl/Cmd + Enter to send</span>
        {voiceSupported && <button type="button" className="voice-button" data-voice-target="#message-body" aria-pressed="false" aria-label="Start voice typing" title="Voice typing"><Icon name="mic" /></button>}
        <button className="send-button" type="submit" aria-label={editing ? "Save message" : "Send message"} title={editing ? "Save changes" : "Send message"}><Icon name={editing ? "check" : "send"} /></button></div>
      <input type="hidden" name="channel" value={channel} />
    </form>
  );
});
