import {
  CHUNK_BYTES,
  MAX_WORKSPACE_BYTES,
  validRevision,
  compressWorkspace,
  decompressWorkspace,
} from "./workspace-codec.js";

/** Implements Android's account-private revision pointer, immutable GZIP blobs and transactional publication. @param {object} client Initialized Firebase client. @param {string} uid Verified owner UID. @returns {object} Remote adapter. */
export function firestoreWorkspace({ sdk, db }, uid) {
  const head = sdk.doc(db, "contextAccounts", uid, "workspace", "current"),
    blobs = sdk.collection(db, "contextAccounts", uid, "blobs");
  let pushed = null;
  /** Reads exactly the declared immutable blob parts. @param {string} id Blob ID. @returns {Promise<Uint8Array>} Payload. */
  async function readBlob(id) {
    const ref = sdk.doc(blobs, id),
      meta = (await sdk.getDocFromServer(ref)).data(),
      size = meta?.bytes,
      count = Math.ceil(size / CHUNK_BYTES);
    if (
      !Number.isInteger(size) ||
      size < 1 ||
      size > MAX_WORKSPACE_BYTES ||
      meta.parts !== count
    )
      throw Error("The account sync data is incomplete.");
    const output = new Uint8Array(size);
    for (let start = 0; start < count; start += 12) {
      const parts = await Promise.all(
        Array.from({ length: Math.min(12, count - start) }, (_, offset) =>
          sdk.getDocFromServer(sdk.doc(ref, "parts", String(start + offset))),
        ),
      );
      for (const [offset, part] of parts.entries()) {
        const index = start + offset,
          bytes = part.data()?.data?.toUint8Array();
        if (
          !bytes ||
          bytes.length !== Math.min(CHUNK_BYTES, size - index * CHUNK_BYTES)
        )
          throw Error("An account sync data part is missing.");
        output.set(bytes, index * CHUNK_BYTES);
      }
    }
    return output;
  }
  /** Stages bounded immutable parts before their descriptor becomes visible. @param {string} id Blob ID. @param {Uint8Array} bytes Payload. @returns {Promise<void>} Completion. */
  async function writeBlob(id, bytes) {
    const ref = sdk.doc(blobs, id),
      parts = Math.ceil(bytes.length / CHUNK_BYTES);
    for (let start = 0; start < parts; start += 12) {
      const batch = sdk.writeBatch(db);
      for (let index = start; index < Math.min(start + 12, parts); index++)
        batch.set(sdk.doc(ref, "parts", String(index)), {
          data: sdk.Bytes.fromUint8Array(
            bytes.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES),
          ),
        });
      await batch.commit();
    }
    await sdk.setDoc(ref, { bytes: bytes.length, parts });
  }
  /** Retires only an unreferenced workspace blob; archives and attachments are retained. @param {string} revision Superseded revision. @returns {Promise<void>} Best-effort cleanup. */
  async function retire(revision) {
    try {
      const ref = sdk.doc(blobs, `w-${validRevision(revision)}`),
        meta = (await sdk.getDocFromServer(ref)).data();
      if (!meta) return;
      for (let start = 0; start < meta.parts; start += 12) {
        const batch = sdk.writeBatch(db);
        for (let part = start; part < Math.min(start + 12, meta.parts); part++)
          batch.delete(sdk.doc(ref, "parts", String(part)));
        await batch.commit();
      }
      const batch = sdk.writeBatch(db);
      batch.delete(ref);
      await batch.commit();
    } catch {
      /* Security rules retain any blob still referenced by the head. */
    }
  }
  /** Reads the current server snapshot, avoiding repeated payload downloads. @param {object|null} known Previous checkpoint. @returns {Promise<object|null>} Server frame. */
  async function read(known = null) {
    const cached = pushed;
    pushed = null;
    let snapshot = null;
    if (cached && cached.exists()) {
      try {
        if (validRevision(cached.data()?.revision) !== known?.revision)
          snapshot = cached;
      } catch {
        /* Fall back to an authoritative server read if a pushed snapshot is malformed. */
      }
    }
    if (!snapshot) snapshot = await sdk.getDocFromServer(head);
    if (!snapshot.exists()) return null;
    const value = snapshot.data(),
      revision = validRevision(value.revision);
    if (known?.revision === revision)
      return { ...known, segmented: !value.inline };
    const data =
      value.inline?.toUint8Array() || (await readBlob(`w-${revision}`));
    return {
      revision,
      conflicts: value.conflicts || 0,
      document: await decompressWorkspace(data),
      segmented: !value.inline,
    };
  }
  /** Commits once only if no other device changed the revision. @param {object|null} previous Expected checkpoint. @param {object} document Merged document. @param {number} conflicts Competing fields. @returns {Promise<object|null>} New frame or retry. */
  async function publish(previous, document, conflicts = 0) {
    const revision = crypto.randomUUID(),
      bytes = await compressWorkspace(document),
      inline = bytes.length <= CHUNK_BYTES;
    if (!inline) await writeBlob(`w-${revision}`, bytes);
    if (previous && conflicts > 0) {
      const archive = sdk.doc(blobs, `c-${previous.revision}`);
      if (!(await sdk.getDocFromServer(archive)).exists())
        await writeBlob(
          `c-${previous.revision}`,
          await compressWorkspace(previous.document),
        );
    }
    const total = Math.min(2147483647, (previous?.conflicts || 0) + conflicts);
    const accepted = await sdk.runTransaction(db, async (transaction) => {
      const current = await transaction.get(head);
      if ((current.data()?.revision || null) !== (previous?.revision || null))
        return false;
      transaction.set(head, {
        revision,
        conflicts: total,
        ...(inline ? { inline: sdk.Bytes.fromUint8Array(bytes) } : {}),
      });
      return true;
    });
    if (!accepted) {
      if (!inline) void retire(revision);
      return null;
    }
    if (previous?.segmented) void retire(previous.revision);
    return { revision, document, conflicts: total, segmented: !inline };
  }
  /** Follows the revision pointer rather than polling the whole workspace. @param {Function} next Revision callback. @param {Function} error Permission/connectivity failure. @returns {Function} Unsubscribe. */
  function listen(next, error) {
    const off = sdk.onSnapshot(
      head,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
          pushed = snapshot;
          next(snapshot.data()?.revision || "");
        }
      },
      error,
    );
    return () => {
      pushed = null;
      off();
    };
  }
  return {
    read,
    publish,
    listen,
    readAttachment: (id) => readBlob(`a-${validRevision(id)}`),
  };
}
