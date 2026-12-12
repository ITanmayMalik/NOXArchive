/** Fingerprints the canonical DOM text without retaining a second document copy per comment. @param {string} text Canonical text. @returns {string} Bounded comparison fingerprint. */
function fingerprint(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return `${text.length}:${hash >>> 0}`;
}

/** Captures exact UTF-16 offsets and surrounding text for a selected passage. @param {string} text Canonical DOM text. @param {number} start Inclusive offset. @param {number} end Exclusive offset. @returns {object|null} Portable anchor or null for an invalid selection. */
export function passageAnchor(text, start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length || end <= start || !text.slice(start,end).trim()) return null;
  return {start,end,quote:text.slice(start,end),before:text.slice(Math.max(0,start-32),start),after:text.slice(end,end+32),revision:fingerprint(text)};
}

/** Resolves an unchanged passage conservatively; ambiguous or edited passages remain unattached. @param {string} text Current canonical DOM text. @param {object|null} anchor Stored anchor. @returns {object|null} Current offsets or null when the original passage cannot be identified safely. */
export function resolvePassage(text, anchor) {
  if (!anchor || typeof anchor.quote !== "string" || !anchor.quote) return null;
  if (anchor.revision === fingerprint(text) && text.slice(anchor.start,anchor.end) === anchor.quote) return {start:anchor.start,end:anchor.end};
  const matches = [];
  for (let offset = text.indexOf(anchor.quote); offset !== -1; offset = text.indexOf(anchor.quote,offset+1)) {
    const end = offset + anchor.quote.length;
    if (typeof anchor.before !== "string" || typeof anchor.after !== "string") return null;
    if (text.slice(Math.max(0,offset-anchor.before.length),offset) === anchor.before && text.slice(end,end+anchor.after.length) === anchor.after) matches.push({start:offset,end});
    if (matches.length > 1) return null;
  }
  return matches.length === 1 ? matches[0] : null;
}

/** Converts canonical text offsets to a range across formatting nodes without modifying the editor. @param {Element} editor Rich text body. @param {object} offsets Inclusive/exclusive UTF-16 offsets. @returns {Range|null} Native range or null for missing text. */
export function passageRange(editor, offsets) {
  if (!offsets) return null;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let position = 0, start = null, end = null, node;
  while ((node = walker.nextNode())) {
    if (!start && offsets.start <= position+node.length) start = [node,Math.max(0,offsets.start-position)];
    if (offsets.end <= position+node.length) { end = [node,offsets.end-position]; break; }
    position += node.length;
  }
  if (!start || !end) return null;
  const range = document.createRange(); range.setStart(...start); range.setEnd(...end); return range;
}
