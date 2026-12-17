/** A chat picture is a small data URL made on the sender's device. The Firestore rules hold the same limit. */
export const CHAT_IMAGE_LIMIT = 200_000;
/** Body stored for a picture sent without words, so older apps and previews have something to show. */
export const PHOTO_TEXT = "Photo";
/** @param {unknown} value Candidate. @returns {string} The data URL when it is safe to display, otherwise "". */
export function chatImage(value) {
  return typeof value === "string" && value.length <= CHAT_IMAGE_LIMIT && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : "";
}
