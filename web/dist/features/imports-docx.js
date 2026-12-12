export const DOCX_XML_LIMIT = 4 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

/**
 * Reads a stream while enforcing an actual expanded-byte limit rather than trusting archive metadata.
 * @param {ReadableStream<Uint8Array>} stream Decoded or input byte stream.
 * @param {number} limit Maximum accepted bytes.
 * @returns {Promise<Uint8Array>} Complete bounded byte array.
 */
export async function boundedStream(stream, limit) {
  const reader = stream.getReader(); const chunks = []; let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); throw Error("Expanded file data exceeds the safe import limit."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const output = new Uint8Array(total); let position = 0;
  for (const chunk of chunks) { output.set(chunk, position); position += chunk.byteLength; }
  return output;
}

/**
 * Computes ZIP's CRC-32 checksum to reject corrupted document entries.
 * @param {Uint8Array} bytes Uncompressed entry bytes.
 * @returns {number} Unsigned CRC-32 value.
 */
export function zipCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Feeds small compressed chunks so a single stream transform cannot queue an enormous expanded buffer.
 * @param {Uint8Array} bytes Raw-deflate input bytes.
 * @returns {ReadableStream<Uint8Array>} Backpressure-aware bounded input chunks.
 */
function compressedStream(bytes) {
  let position = 0;
  return new ReadableStream({
    /** Provides the next small raw-deflate input chunk. @param {ReadableStreamDefaultController} controller Stream controller. */
    pull(controller) { if (position >= bytes.length) controller.close(); else { controller.enqueue(bytes.subarray(position, position + 1024)); position += 1024; } },
  });
}

/**
 * Extracts only word/document.xml from a bounded, unencrypted non-ZIP64 DOCX archive.
 * @param {Uint8Array} bytes Original ZIP bytes, already limited to eight MiB.
 * @returns {Promise<Uint8Array>} Checked XML bytes, no larger than four MiB.
 */
export async function docxDocumentBytes(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let eocd = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65_557); index--) {
    if (view.getUint32(index, true) === 0x06054b50 && index + 22 + view.getUint16(index + 20, true) === bytes.length) { eocd = index; break; }
  }
  if (eocd < 0) throw Error("DOCX is not a complete ZIP archive. Save a new .docx copy and try again.");
  const count = view.getUint16(eocd + 10, true), size = view.getUint32(eocd + 12, true), start = view.getUint32(eocd + 16, true);
  if (view.getUint16(eocd + 4, true) || view.getUint16(eocd + 6, true) || view.getUint16(eocd + 8, true) !== count) throw Error("Split DOCX archives are not supported.");
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) throw Error("ZIP64 documents are not supported. Export a smaller DOCX or plain-text file.");
  if (!count || count > 2048 || start + size > eocd) throw Error("DOCX archive directory is invalid or too large.");
  let position = start, target = null;
  for (let index = 0; index < count; index++) {
    if (position + 46 > start + size || view.getUint32(position, true) !== 0x02014b50) throw Error("DOCX archive directory is malformed.");
    const flags = view.getUint16(position + 8, true), method = view.getUint16(position + 10, true), crc = view.getUint32(position + 16, true);
    const compressed = view.getUint32(position + 20, true), expanded = view.getUint32(position + 24, true), nameLength = view.getUint16(position + 28, true);
    const extraLength = view.getUint16(position + 30, true), commentLength = view.getUint16(position + 32, true), disk = view.getUint16(position + 34, true), offset = view.getUint32(position + 42, true);
    if (flags & 0x41) throw Error("Password-protected or encrypted DOCX archives cannot be imported.");
    if (disk || [compressed, expanded, offset].includes(0xffffffff)) throw Error("Split or ZIP64 DOCX entries are not supported.");
    if (position + 46 + nameLength + extraLength + commentLength > start + size) throw Error("DOCX entry metadata extends outside its directory.");
    const name = new TextDecoder().decode(bytes.subarray(position + 46, position + 46 + nameLength));
    if (name.includes("\0") || name.split(/[\\/]/).includes("..") || name.startsWith("/")) throw Error("DOCX contains an unsafe archive path.");
    if (name === "word/document.xml") {
      if (target) throw Error("DOCX contains duplicate main document entries.");
      target = { flags, method, crc, compressed, expanded, offset, name };
    }
    position += 46 + nameLength + extraLength + commentLength;
  }
  if (position !== start + size || !target) throw Error("DOCX does not contain a valid main document.");
  if (!target.expanded || target.expanded > DOCX_XML_LIMIT) throw Error("DOCX expanded document exceeds the four MiB safety limit.");
  if (![0, 8].includes(target.method)) throw Error("DOCX uses unsupported compression. Save a standard DOCX copy and try again.");
  const local = target.offset;
  if (local + 30 > start || view.getUint32(local, true) !== 0x04034b50) throw Error("DOCX main document header is invalid.");
  if (view.getUint16(local + 6, true) !== target.flags || view.getUint16(local + 8, true) !== target.method) throw Error("DOCX document metadata is inconsistent.");
  const localNameLength = view.getUint16(local + 26, true), extra = view.getUint16(local + 28, true);
  const bodyStart = local + 30 + localNameLength + extra;
  if (bodyStart + target.compressed > start || new TextDecoder().decode(bytes.subarray(local + 30, local + 30 + localNameLength)) !== target.name) throw Error("DOCX main document data is outside the archive bounds.");
  const compressed = bytes.subarray(bodyStart, bodyStart + target.compressed);
  let output;
  if (target.method === 0) { if (target.compressed !== target.expanded) throw Error("Stored DOCX entry has inconsistent byte sizes."); output = compressed.slice(); }
  else {
    if (typeof DecompressionStream !== "function") throw Error("This browser cannot decompress DOCX files. Use a current browser or export plain text.");
    let inflater;
    try { inflater = new DecompressionStream("deflate-raw"); }
    catch { throw Error("This browser cannot decompress standard DOCX files. Use a current browser or export plain text."); }
    try { output = await boundedStream(compressedStream(compressed).pipeThrough(inflater), DOCX_XML_LIMIT); }
    catch (error) { throw Error(error.message.includes("limit") ? error.message : "DOCX compressed data could not be decoded."); }
  }
  if (output.byteLength !== target.expanded || zipCrc32(output) !== target.crc) throw Error("DOCX document data is incomplete or corrupted.");
  return output;
}

/**
 * Decodes UTF-8 or BOM-marked UTF-16 without silently replacing damaged characters.
 * @param {Uint8Array} bytes File or XML bytes.
 * @returns {string} Decoded source text.
 */
export function decodeImportText(bytes) {
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
    return decoder.decode(bytes);
  } catch { throw Error("File text is not valid UTF-8 or BOM-marked UTF-16. Re-save it with one of those encodings."); }
}

/**
 * Reads only visible Word paragraph text, discarding images, relationships, field instructions and deleted changes.
 * @param {string} xml Decoded word/document.xml.
 * @returns {string} Plain document body.
 */
export function docxPlainText(xml) {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw Error("DOCX XML entities and document types are not supported.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const root = doc.documentElement;
  const namespaces = ["http://schemas.openxmlformats.org/wordprocessingml/2006/main", "http://purl.oclc.org/ooxml/wordprocessingml/main"];
  if (root.localName !== "document" || !namespaces.includes(root.namespaceURI) || doc.getElementsByTagName("parsererror").length) throw Error("DOCX main document XML is malformed or unsupported.");
  /** Collects visible inline Word text without evaluating embedded markup. @param {Element} node XML node. @returns {string} Visible text. */
  function inline(node) {
    if (!namespaces.includes(node.namespaceURI) || ["del", "instrText", "delText"].includes(node.localName)) return "";
    if (node.localName === "t") return node.textContent;
    if (node.localName === "tab") return "\t";
    if (["br", "cr"].includes(node.localName)) return "\n";
    if (node.localName === "p") return "";
    return [...node.children].map(inline).join("");
  }
  return [...doc.getElementsByTagNameNS(root.namespaceURI, "p")]
    .filter((paragraph) => { let parent = paragraph.parentElement; while (parent) { if (parent.namespaceURI === root.namespaceURI && parent.localName === "del") return false; parent = parent.parentElement; } return true; })
    .map((paragraph) => [...paragraph.children].map(inline).join("")).join("\n");
}
