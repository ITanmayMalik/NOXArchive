import { chatImage } from "../chat-image.js";
/** Converts trusted Firestore timestamps without inventing delivery evidence. @param {unknown} value Timestamp. @returns {number|null} Epoch millis. */
export function timestamp(value) {
  return value?.toMillis?.() ?? null;
}
/** Projects Android's message schema into the website without retaining text in an unsent tombstone. @param {object} document Firestore document. @param {string} channel Web conversation ID. @param {string} uid Current account. @param {Array} members Roster. @param {Array} presence Read markers. @returns {object} Message record. */
export function cloudMessage(
  document,
  channel,
  uid,
  members = [],
  presence = [],
) {
  const data = document.data({ serverTimestamps: "estimate" }),
    at = timestamp(data.sentAt),
    sender = members.find((member) => member.uid === data.sender),
    own = data.sender === uid,
    unsent = !!data.unsent,
    readBy =
      at === null
        ? []
        : presence
            .filter((item) => item.uid !== uid && timestamp(item.readAt) >= at)
            .map(
              (item) =>
                members.find((member) => member.uid === item.uid)?.name ||
                "Teammate",
            );
  return {
    id: document.id,
    channel,
    cloud: true,
    senderUid: data.sender,
    sender: own ? "You" : sender?.name || "Teammate",
    photo: sender?.photo ? `data:image/jpeg;base64,${sender.photo}` : null,
    body: unsent ? "" : String(data.body || ""),
    ...(!unsent && chatImage(data.image) ? { image: data.image } : {}),
    createdAt: at === null ? null : new Date(at).toISOString(),
    sentAt: at,
    time:
      at === null
        ? "Sending…"
        : new Date(at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
    pending: !!document.metadata?.hasPendingWrites,
    serverSaved:
      !document.metadata?.hasPendingWrites && !document.metadata?.fromCache,
    readBy,
    peerCount: Math.max(0, members.length - 1),
    ...(unsent ? { unsentAt: timestamp(data.unsentAt) || true } : {}),
    ...(!unsent && data.replyToId
      ? {
          replyTo: {
            id: data.replyToId,
            sender:
              data.replyToSender === uid
                ? "You"
                : members.find((member) => member.uid === data.replyToSender)
                    ?.name || "Teammate",
            body: data.replyToPreview || "",
          },
        }
      : {}),
  };
}
