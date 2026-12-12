import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Modal, { CloseButton } from "../../components/chats/LegacyDialog.jsx";
import Icon, { ProjectGlyph, initials } from "../../components/chats/Icon.jsx";
import { useWorkspace } from "../../core/workspace.js";
import { profilePhoto } from "../../../../dist/features/profile.js";
import { useChatUi } from "./store.js";
import { hideForMe, unsend, forwardTo } from "./actions.js";

const when = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? "Not recorded" : d.toLocaleString(); };
const Actions = ({ children, onClose }) => <div className="modal-actions"><CloseButton onClick={onClose} />{children}</div>;

function Info({ id, close }) {
  const m = useWorkspace((s) => s.messages.find((x) => x.id === id));
  if (!m) return null;
  const rows = m.cloud
    ? [["From", m.sender], ["Sent", m.createdAt ? when(m.createdAt) : "Awaiting server confirmation"], ["Read by", m.readBy?.join(", ") || "No peer read receipt received"]]
    : [["From", m.sender], ["Created", m.createdAt ? when(m.createdAt) : `Time: ${m.time} · date not recorded`], ["Saved", m.unsentAt ? "Tombstone saved on this browser" : "On this browser"],
      ["Delivered to others", "Unavailable · live messaging is not connected"], ["Read by others", "Unavailable · no remote receipt received"],
      ...(m.localReadAt ? [["Read on this device", when(m.localReadAt)]] : []), ...(m.editedAt ? [["Edited", when(m.editedAt)]] : []), ...(m.forwardedFrom ? [["Forwarded", "Yes"]] : [])];
  return (
    <Modal title="Message info" onClose={close}>
      <section className="message-info"><p className="message-info-preview">{m.unsentAt ? "You unsent this message." : m.body.slice(0, 240)}</p>
        <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="muted">This website is a local preview. Saved locally does not mean delivered or read on someone else's device.</p></section>
    </Modal>
  );
}
function Forward({ id, close }) {
  const m = useWorkspace((s) => s.messages.find((x) => x.id === id));
  const projects = useWorkspace((s) => s.projects), directs = useWorkspace((s) => s.directs);
  const [q, setQ] = useState(""), [picked, setPicked] = useState([]), [err, setErr] = useState("");
  if (!m) return null;
  const all = [...projects.map((p) => ({ id: p.id, name: p.name, kind: "Project chat" })), ...directs.map((d) => ({ id: d.id, name: d.name, kind: "Direct message" }))].filter((c) => c.id !== m.channel);
  const shown = all.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
  const submit = (e) => {
    e.preventDefault(); if (!picked.length || picked.length > 5) return setErr("Choose between 1 and 5 available conversations.");
    forwardTo(id, picked); useChatUi.getState().announce(`Forwarded locally to ${picked.length} ${picked.length === 1 ? "conversation" : "conversations"}.`); close();
  };
  return (
    <Modal title="Forward message" onClose={close}>
      <form id="message-forward-form" data-message-id={m.id} onSubmit={submit}>
        <p className="message-info-preview">{m.body}</p>
        <label>Find a conversation<input id="forward-search" type="search" autoComplete="off" placeholder="Project or teammate" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <fieldset className="forward-destinations"><legend>Choose up to 5 conversations</legend>
          {shown.map((c) => <label key={c.id}><input type="checkbox" name="destination" value={c.id} checked={picked.includes(c.id)} onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} /><span><strong>{c.name}</strong><small>{c.kind}</small></span></label>)}
          {!all.length && <p>No other conversations yet.</p>}
        </fieldset>
        {all.length > 0 && !shown.length && <p id="forward-empty">No matching conversations.</p>}
        <p className="muted">Copies are marked Forwarded and saved on this browser. They are not delivered to teammates.</p>
        <p id="forward-error" role="alert">{err}</p>
        <Actions onClose={close}><button type="submit" className="button primary" disabled={!all.length}>Forward</button></Actions>
      </form>
    </Modal>
  );
}
function NewMessage({ close }) {
  const directs = useWorkspace((s) => s.directs), nav = useNavigate();
  return (
    <Modal title="Start a conversation" onClose={close}>
      <p className="muted">Choose a teammate from this local preview.</p>
      <div className="people-picker">{directs.map((d) => <button key={d.id} className="conversation" data-action="message-person" data-id={d.id} onClick={() => { close(); nav(`/chats/${d.id}`); }}><span className={`avatar ${d.color}`}>{d.name.split(" ").map((n) => n[0]).join("")}</span><span><strong>{d.name}</strong><small>{d.role}</small></span></button>)}</div>
    </Modal>
  );
}
/** Conversation details, matching the legacy chat-details markup. */
function ChatDetails({ channelId, close }) {
  const s = useWorkspace((x) => x), nav = useNavigate();
  const project = [...s.projects, ...(s.groupChats || [])].find((i) => i.id === channelId), direct = project ? null : s.directs.find((i) => i.id === channelId), c = project || direct;
  if (!c) return <Modal title="Chat info" onClose={close}><section className="chat-details"><p>This conversation is no longer available.</p><p className="account-field-help">Close this dialog and choose another chat.</p></section></Modal>;
  const count = s.messages.filter((m) => m.channel === channelId).length;
  const members = [...new Set((project ? project.members || [] : ["You", direct.name]).filter((n) => typeof n === "string" && n.trim()))];
  const notes = project ? s.notes.filter((n) => n.project === project.id).length : 0, tasks = project ? s.tasks.filter((t) => t.project === project.id).length : 0;
  const display = (n) => (n === "You" ? String(s.profile?.displayName || "You").trim().slice(0, 80) || "You" : n);
  return (
    <Modal title="Chat info" onClose={close}>
      <section className="chat-details">
        <header className="chat-details-hero"><span className={`chat-details-conversation-avatar ${project ? "chat-details-project-avatar" : ""}`} aria-hidden="true">{project ? <ProjectGlyph glyph={project.icon} color={project.color} photo={project.iconPhoto} /> : initials(c.name)}</span><h3>{c.name}</h3><span className="chat-details-kind">{project ? (project.kind === "group" ? "Group chat" : "Project chat") : "Direct message"}</span></header>
        <dl className="chat-details-stats"><div><dt>Members</dt><dd>{members.length}</dd></div><div><dt>Messages</dt><dd>{count}</dd></div></dl>
        <section className="chat-details-section"><h4>About</h4><p>{project ? project.description || "No project description yet." : direct.role ? `${direct.role}. A direct conversation between you and ${direct.name}.` : `A direct conversation between you and ${direct.name}.`}</p></section>
        {project && project.kind !== "group" && <section className="chat-details-section"><h4>Project workspace</h4><button className="chat-details-resource" data-action="navigate" data-id={`project/${project.id}`} onClick={() => { close(); nav(`/project/${project.id}`); }}><Icon name="projects" /><span><strong>Open {project.name}</strong><small>{notes} {notes === 1 ? "document" : "documents"} · {tasks} work {tasks === 1 ? "item" : "items"}</small></span></button></section>}
        <section className="chat-details-section"><div className="chat-details-section-heading"><h4>Members</h4><span>{members.length}</span></div>
          <ul className="chat-details-members">{members.map((n) => {
            const dm = n !== "You" ? s.directs.find((d) => d.name === n) : null, photo = n === "You" ? profilePhoto(s.profilePhoto) : null;
            return <li key={n}><span className={`avatar chat-details-avatar ${n === "You" ? "mine" : "blue"}`} aria-hidden="true">{photo ? <img src={photo} alt="" /> : initials(display(n))}</span>
              <span className="chat-details-member-copy"><strong>{display(n)}{n === "You" && <span className="chat-details-you">you</span>}</strong><small>{n === "You" ? "Your browser profile" : dm?.role || "Project member"}</small></span>
              {dm && <button type="button" className="button secondary" data-action="message-person" data-id={dm.id} aria-label={`Message ${n}`} onClick={() => { close(); nav(`/chats/${dm.id}`); }}>Message</button>}</li>; })}</ul></section>
      </section>
    </Modal>
  );
}
/** Renders whichever dialog is requested; subscribes only to the dialog slot. */
export default function DialogHost() {
  const d = useChatUi((s) => s.dialog), close = useChatUi((s) => s.closeDialog);
  const messages = useWorkspace((s) => s.messages);
  if (!d) return null;
  if (d.type === "info") return <Info id={d.id} close={close} />;
  if (d.type === "forward") return <Forward id={d.id} close={close} />;
  if (d.type === "new") return <NewMessage close={close} />;
  if (d.type === "details") return <ChatDetails channelId={d.id} close={close} />;
  if (d.type === "unsend") {
    const m = messages.find((x) => x.id === d.id); if (!m) return null;
    const go = (e) => { e.preventDefault(); unsend(d.id); useChatUi.getState().announce("Message unsent on this browser. Remote copies were not changed."); close(); };
    return <Modal title="Unsend message?" onClose={close}><form id="message-delete-form" data-message-id={m.id} data-unsend="true" onSubmit={go}><p>This replaces your message with an unsent placeholder and removes its text and reactions from this browser's saved conversation. Live messaging is not connected, so it cannot remove copies on another person's device.</p><p className="message-info-preview">{m.body.slice(0, 240)}</p><Actions onClose={close}><button type="submit" className="button primary">Unsend locally</button></Actions></form></Modal>;
  }
  const ids = d.ids.filter((id) => messages.some((m) => m.id === id)), one = ids.length === 1 ? messages.find((m) => m.id === ids[0]) : null;
  const go = (e) => { e.preventDefault(); hideForMe(ids); useChatUi.getState().cancelSelect(); useChatUi.getState().announce(`Deleted ${ids.length} ${ids.length === 1 ? "message" : "messages"} for you.`); close(); };
  return (
    <Modal title={ids.length > 1 ? `Delete ${ids.length} messages for you?` : "Delete message for you?"} onClose={close}>
      <form id="message-delete-form" onSubmit={go}>
        <p>{ids.length > 1 ? "This hides these messages from your local chat. It does not delete them for anyone else." : "This hides the message from your local chat. It does not delete it for anyone else."}</p>
        {one && <p className="message-info-preview">{one.unsentAt ? "You unsent this message." : one.body.slice(0, 240)}</p>}
        <Actions onClose={close}><button type="submit" className="button primary" disabled={!ids.length}>Delete for me</button></Actions>
      </form>
    </Modal>
  );
}
