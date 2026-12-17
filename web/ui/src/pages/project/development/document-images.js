const IMAGE = /<img\b[^>]*?\ssrc="(data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*)"/g;

/** Pictures inside a project's documents, read from the documents themselves so each is stored only once. */
export function documentImages(notes, projectId) {
  const found = new Map();
  for (const note of notes || []) {
    if (note.project !== projectId) continue;
    for (const [, src, type] of String(note.html || "").matchAll(IMAGE)) {
      if (!found.has(src)) found.set(src, { src, type: type === "jpeg" ? "jpg" : type, noteId: note.id, title: note.body?.trim().split("\n")[0].slice(0, 80) || "Untitled document" });
    }
  }
  return [...found.values()];
}
