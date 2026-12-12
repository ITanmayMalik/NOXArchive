export const CHUNK_BYTES = 524288,
  MAX_WORKSPACE_BYTES = 128 * 1024 * 1024;
/** Validates a canonical Firestore-safe revision. @param {unknown} value Revision. @returns {string} UUID. */
export function validRevision(value) {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
      value,
    )
  )
    throw Error("The account snapshot has an invalid revision.");
  return value;
}
/** Validates the Android document without coercing or discarding unknown project fields. @param {unknown} value Decoded data. @returns {object} Validated document. */
export function validateWorkspace(value) {
  if (
    !value ||
    !Array.isArray(value.projects) ||
    typeof value.displayName !== "string"
  )
    throw Error("The account workspace format is invalid.");
  const ids = new Set();
  for (const project of value.projects) {
    if (
      !project ||
      typeof project.id !== "string" ||
      !project.id ||
      ids.has(project.id)
    )
      throw Error("The account contains invalid project identifiers.");
    ids.add(project.id);
    for (const key of ["notes", "tasks", "sprints"]) {
      if (project[key] !== undefined && !Array.isArray(project[key]))
        throw Error("The account contains an invalid collection.");
      const seen = new Set();
      for (const record of project[key] || []) {
        if (
          !record ||
          typeof record.id !== "string" ||
          !record.id ||
          seen.has(record.id)
        )
          throw Error("The account contains invalid record identifiers.");
        seen.add(record.id);
      }
    }
  }
  return value;
}
/** Bounds streamed gzip output before allocating an unbounded decompression result. @param {ReadableStream} stream Compressed or decompressed bytes. @param {number} limit Maximum output. @returns {Promise<Uint8Array>} Exact bytes. */
async function bounded(stream, limit) {
  const reader = stream.getReader(),
    parts = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit)
        throw Error("The account workspace exceeds the supported size.");
      parts.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}
/** Produces Android-compatible GZIP JSON. @param {object} document Canonical document. @returns {Promise<Uint8Array>} Gzip payload. */
export async function compressWorkspace(document) {
  validateWorkspace(document);
  const bytes = new TextEncoder().encode(JSON.stringify(document));
  if (bytes.byteLength > MAX_WORKSPACE_BYTES)
    throw Error("The account workspace exceeds the supported size.");
  return bounded(
    new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip")),
    MAX_WORKSPACE_BYTES,
  );
}
/** Reads Android-compatible GZIP JSON with a strict expansion bound. @param {Uint8Array} bytes Compressed data. @returns {Promise<object>} Canonical document. */
export async function decompressWorkspace(bytes) {
  if (!bytes?.length || bytes.length > MAX_WORKSPACE_BYTES)
    throw Error("The account snapshot size is invalid.");
  const output = await bounded(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
    MAX_WORKSPACE_BYTES,
  );
  let value;
  try {
    value = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(output),
    );
  } catch {
    throw Error("The account workspace could not be decoded.");
  }
  return validateWorkspace(value);
}
