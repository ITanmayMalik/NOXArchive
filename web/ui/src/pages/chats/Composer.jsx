import { memo, useEffect, useRef, useState } from "react";
import Icon from "../../components/chats/Icon.jsx";
import { useWorkspace, getWorkspace } from "../../core/workspace.js";
import { voiceSupported } from "../../../../dist/features/voice-typing.js";
import { useChatUi, drafts } from "./store.js";
import { sendMessage, editMessage } from "./actions.js";
import { MAX_LENGTH } from "./logic.js";
import { compressImage, IMAGE_ACCEPT } from "../docs/image-compress.js";
import { CHAT_IMAGE_LIMIT } from "../../../../dist/features/chat-image.js";

/** Legacy composer for one conversation (keyed by channel so drafts never leak between chats). */
export default memo(function Composer({ channel, name, direct }) {
  const reply = useChatUi((s) => s.replyIds[channel]), editId = useChatUi((s) => s.editIds[channel]);
  const target = useWorkspace((s) => s.messages.find((m) => m.id === (editId || reply) && m.channel === channel && !m.unsentAt && !m.hiddenForYou));
  const editing = !!(editId && target && target.sender === "You"), replying = !!(reply && target && !editing);
  const [text, setText] = useState(drafts[channel] || ""), ref = useRef(null), before = useRef("");
  const [image, setImage] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false), picker = useRef(null);
  const attach = async (file) => {
    if (!file) return;
    setProblem(""); setBusy(true);
    try { setImage(await compressImage(file, CHAT_IMAGE_LIMIT)); ref.current?.focus(); }
    catch (error) { setProblem(error.message); }
    finally { setBusy(false); }
  };
  const set = (v) => { setText(v); if (!editing) drafts[channel] = v; };
  const clear = () => useChatUi.setState((s) => ({ replyIds: { ...s.replyIds, [channel]: null }, editIds: { ...s.editIds, [channel]: null } }));
  useEffect(() => {
    if (editing) { before.current = drafts[channel] || ""; setText(target.body); }
    if (editing || replying) { const el = ref.current; el?.focus({ preventScroll: true }); }
  }, [editId, reply]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sent = (e) => { if (e.detail === channel) { setText(""); setImage(""); } };
    const edited = (e) => { if (e.detail === channel) setText(before.current); };
    window.addEventListener("nox-chat-sent", sent); window.addEventListener("nox-chat-edited", edited);
    return () => { window.removeEventListener("nox-chat-sent", sent); window.removeEventListener("nox-chat-edited", edited); };
  }, [channel]);
  useEffect(() => { const el = ref.current; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 140)}px`; }, [text]);
  const cancel = () => { if (editing) setText(before.current); clear(); ref.current?.focus(); };
  const submit = (e) => {
    e?.preventDefault(); const t = text.trim(); if (busy || !t && !(image && !editing)) return;
    if (editing) { editMessage(editId, t); setText(before.current); } else { sendMessage(channel, t, replying ? target : null, image); setText(""); setImage(""); drafts[channel] = ""; }
    clear(); ref.current?.focus();
  };
  const key = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ref.current.form.requestSubmit(); }
    else if (e.key === "Escape" && (editing || replying)) { e.preventDefault(); cancel(); }
    else if (e.key === "ArrowUp" && !text && !editing) {
      const last = getWorkspace().messages.filter((m) => m.channel === channel && m.sender === "You" && !m.unsentAt && !m.hiddenForYou).at(-1);
      if (last) { e.preventDefault(); useChatUi.getState().setEdit(channel, last.id); }
    }
  };
  return (
    <form className="composer" id="message-form" onSubmit={submit}>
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
      <textarea id="message-body" ref={ref} rows={1} aria-keyshortcuts="Control+Enter Meta+Enter" maxLength={MAX_LENGTH} required={!image} value={text} onPaste={(e) => { const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/")); if (file && !editing) { e.preventDefault(); attach(file); } }} onChange={(e) => set(e.target.value)} onKeyDown={key} placeholder={direct ? `Message ${name}` : "Write a message…"} />
      <div className="composer-bottom"><span>Plain text · Ctrl/Cmd + Enter to send</span>
        {voiceSupported && <button type="button" className="voice-button" data-voice-target="#message-body" aria-pressed="false" aria-label="Start voice typing" title="Voice typing"><Icon name="mic" /></button>}
        <button className="send-button" type="submit" aria-label={editing ? "Save message" : "Send message"} title={editing ? "Save changes" : "Send message"}><Icon name={editing ? "check" : "send"} /></button></div>
      <input type="hidden" name="channel" value={channel} />
    </form>
  );
});
