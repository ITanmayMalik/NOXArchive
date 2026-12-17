/** The video id in the first YouTube link found in some text, or "". Only the 11-character id is ever used to build addresses. */
export function youtubeId(text) {
  const found = /(?:^|[\s(<"'])(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(String(text ?? ""));
  return found ? found[1] : "";
}
