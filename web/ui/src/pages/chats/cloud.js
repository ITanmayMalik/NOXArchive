// The UI state cloud chat (dist/features/cloud/cloud-chat.js) reads and clears, backed by the React chat stores.
import { drafts, useChatUi } from "./store.js";

/** A view of one composer map in the chat store; deleting a key clears it for that conversation. */
const byChannel = (key) => new Proxy({}, {
  get: (_, channel) => useChatUi.getState()[key][channel] || undefined,
  deleteProperty: (_, channel) => { useChatUi.setState((s) => ({ [key]: { ...s[key], [channel]: null } })); return true; },
});

export const chatHostUi = {
  chatDrafts: new Proxy(drafts, {
    set: (target, channel, value) => {
      target[channel] = value;
      // cloud chat empties a draft once the server accepted the message; tell the composer to clear too
      if (value === "") window.dispatchEvent(new CustomEvent("nox-chat-sent", { detail: channel }));
      return true;
    },
  }),
  chatReplyByChannel: byChannel("replyIds"),
  chatEditingByChannel: byChannel("editIds"),
};
