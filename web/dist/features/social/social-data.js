/** Validates an exact public handle without exposing email addresses or fuzzy account enumeration. @param {string} value User-entered handle. @returns {string} Canonical username. */
export function normalizeUsername(value) {
  const name = String(value).trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9_]{2,23}$/.test(name))
    throw Error("Use a username with 3 to 24 letters, numbers or underscores.");
  return name;
}
/** Computes the same global DM connection key whichever participant starts it. @param {string} first Firebase UID. @param {string} second Firebase UID. @returns {string} Sorted pair key. */
export function directPair(first, second) {
  if (first === second) throw Error("You cannot invite yourself.");
  return [first, second].sort().join("~");
}
/** Converts protected invitation records into public inbox fields. @param {object} document Firestore document. @returns {object} Renderable invitation. */
export function conversationInvitation(document) {
  const data = document.data({ serverTimestamps: "estimate" });
  return {
    id: document.id,
    ...data,
    createdAt: data.createdAt?.toMillis?.() || 0,
    expiresAt: data.expiresAt?.toMillis?.() || 0,
    respondedAt: data.respondedAt?.toMillis?.() || null,
    pendingWrite: !!document.metadata?.hasPendingWrites,
  };
}
/** Identifies actionable incoming/outgoing invitations without treating expiry as acceptance. @param {object} invitation Stored invite. @param {number} now Current time. @returns {boolean} Unexpired pending invitation. */
export function pendingInvitation(invitation, now = Date.now()) {
  return invitation.status === "pending" && invitation.expiresAt > now;
}
/** Validates the name and optional comma/newline-separated group invitations. @param {string} title Group name. @param {string} handles Requested usernames. @returns {object} Clean group draft. */
export function groupDraft(title, handles = "") {
  const name = String(title).trim();
  if (!name || name.length > 120)
    throw Error("Enter a group name of 1 to 120 characters.");
  const usernames = [
    ...new Set(
      String(handles)
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map(normalizeUsername),
    ),
  ];
  if (usernames.length > 20)
    throw Error(
      "Send up to 20 invitations at a time. You can invite more people from group info.",
    );
  return { name, usernames };
}
