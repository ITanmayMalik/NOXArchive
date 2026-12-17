import { chatImage, PHOTO_TEXT } from "../../../../dist/features/chat-image.js";
import { update } from "../../core/workspace.js";
import { toggleMessageReaction } from "../../../../dist/features/chat-interactions.js";
import { unsendMessage, forwardedMessage } from "../../../../dist/features/message-data.js";
import { hideMessages, MAX_LENGTH } from "./logic.js";

const now = () => new Date().toISOString();
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function sendMessage(channel, text, reply, image = "") {
  const picture = chatImage(image), body = text.trim().slice(0, MAX_LENGTH) || (picture ? PHOTO_TEXT : ""); if (!body) return false;
  update((s) => s.messages.push({ id: crypto.randomUUID(), channel, sender: "You", body, time: clock(), createdAt: now(),
    ...(picture ? { image: picture } : {}),
    ...(reply ? { replyTo: { id: reply.id, sender: reply.sender, body: reply.body.slice(0, 240) } } : {}) }));
  return true;
}
export function editMessage(id, text) {
  const body = text.trim().slice(0, MAX_LENGTH); if (!body) return false;
  update((s) => { const m = s.messages.find((x) => x.id === id && x.sender === "You" && !x.unsentAt); if (m) { m.body = body; m.editedAt = now(); } });
  return true;
}
export function reactTo(id, emoji) {
  update((s) => { const m = s.messages.find((x) => x.id === id && !x.unsentAt); if (m) m.reactions = toggleMessageReaction(m, emoji); });
}
export function unsend(id) {
  update((s) => {
    s.messages = s.messages.map((m) => m.id === id && m.sender === "You" && !m.unsentAt ? unsendMessage(m)
      : m.replyTo?.id === id ? { ...m, replyTo: { ...m.replyTo, body: "Message was unsent" } } : m);
  });
}
export function hideForMe(ids) { update((s) => { s.messages = hideMessages(s.messages, ids); }); }
export function forwardTo(id, channels) {
  update((s) => { const src = s.messages.find((m) => m.id === id); if (src) for (const ch of channels) s.messages.push(forwardedMessage(src, ch, crypto.randomUUID())); });
}
export function markRead(ids) {
  const set = new Set(ids), at = now();
  update((s) => { for (const m of s.messages) if (set.has(m.id) && m.sender !== "You" && !m.localReadAt && !m.unsentAt) m.localReadAt = at; });
}
