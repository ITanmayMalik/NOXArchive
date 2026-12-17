// Live sheets in Firestore, under the project they are shared with:
//   contextChatSpaces/{space}/sheets/{id}            title, owner, number of parts
//   .../base/{n}                                     the sheet as it was when shared, written once
//   .../ops/{uuid}                                   every change since, replayed in server order
//   .../presence/{uid}                               who has it open and which cell they are on
// `client` is {sdk, db, uid}: the Firebase functions, database and signed-in account.
import { createLog, diffBooks, packBook, unpackBook, OP_MAX } from "./ops.js";

const PAGE = 500, MAX_PARTS = 40, BEAT = 30000, AWAY = 90000;
const sheetsOf = ({ sdk, db }, space) => sdk.collection(db, "contextChatSpaces", space, "sheets");
const sheetAt = ({ sdk, db }, space, id, ...rest) => sdk.doc(db, "contextChatSpaces", space, "sheets", id, ...rest);
const under = ({ sdk, db }, space, id, name) => sdk.collection(db, "contextChatSpaces", space, "sheets", id, name);

/** Puts a sheet where everyone in the project can open it. @returns {Promise<string>} its id. */
export async function shareSheet(client, space, title, book) {
  const { sdk, db, uid } = client, parts = packBook(book);
  if (parts.length > MAX_PARTS) throw Error("This sheet is too large to share live.");
  const id = crypto.randomUUID(), batch = sdk.writeBatch(db);
  batch.set(sheetAt(client, space, id), { title: title.trim().slice(0, 120) || "Untitled sheet", ownerUid: uid, createdAt: sdk.serverTimestamp(), parts: parts.length });
  parts.forEach((data, i) => batch.set(sheetAt(client, space, id, "base", String(i)), { data }));
  await batch.commit();
  return id;
}

export async function listShared(client, space) {
  const { sdk } = client, found = await sdk.getDocsFromServer(sdk.query(sheetsOf(client, space), sdk.limit(100)));
  return found.docs.map((d) => ({ id: d.id, title: d.data().title, ownerUid: d.data().ownerUid }));
}

/** Stops sharing: everyone keeps the copy they have, and no more changes travel. Sheet owner or project owner only. */
export async function unshareSheet(client, space, id) {
  const { sdk, db } = client;
  for (const name of ["ops", "base"]) {
    for (;;) {
      const found = await sdk.getDocsFromServer(sdk.query(under(client, space, id, name), sdk.limit(name === "ops" ? 400 : MAX_PARTS)));
      if (!found.docs.length) break;
      const batch = sdk.writeBatch(db); found.docs.forEach((d) => batch.delete(d.ref)); await batch.commit();
    }
  }
  const batch = sdk.writeBatch(db); batch.delete(sheetAt(client, space, id)); await batch.commit();
}

/** Groups steps so no single stored change passes the size the database accepts. */
export function chunk(steps, max = OP_MAX) {
  const out = []; let part = [], size = 0;
  const add = (step) => { const n = JSON.stringify(step).length; if (part.length && size + n > max) { out.push(part); part = []; size = 0; } part.push(step); size += n; };
  for (const step of steps) {
    const list = step.k === "cells" ? "c" : step.k === "fmt" ? "f" : null;
    if (!list || JSON.stringify(step).length <= max) { add(step); continue; }
    let slice = [], length = 0;
    for (const item of step[list]) {
      const n = JSON.stringify(item).length + 1;
      if (slice.length && length + n > max - 100) { add({ ...step, [list]: slice }); slice = []; length = 0; }
      slice.push(item); length += n;
    }
    if (slice.length) add({ ...step, [list]: slice });
  }
  if (part.length) out.push(part);
  return out;
}

/**
 * Joins a shared sheet. `onBook(book, remoteSteps)` reports the sheet whenever someone else changes it (and once at the
 * start, with remoteSteps null). `flush()` is called first so an edit not yet sent is not overwritten.
 * @returns {Promise<{send: Function, here: Function, stop: Function}>}
 */
export async function joinSheet(client, space, id, { name, onBook, onTitle, onPeople, onError, onEnded, flush }) {
  const { sdk, uid } = client, clientId = crypto.randomUUID();
  const meta = await sdk.getDocFromServer(sheetAt(client, space, id));
  if (!meta.exists()) throw Object.assign(Error("Sharing was stopped"), { ended: true });
  const parts = await Promise.all(Array.from({ length: meta.data().parts }, (_, i) => sdk.getDocFromServer(sheetAt(client, space, id, "base", String(i)))));
  const log = createLog(unpackBook(parts.map((p) => p.data().data)));
  const ops = under(client, space, id, "ops");
  let pending = [], view, cursor = null, off = null, stopped = false;
  const offs = [];
  const parse = (d) => { const data = d.data(), body = JSON.parse(data.data); return { id: d.id, client: body.client, seen: body.seen, steps: body.steps }; };
  const after = () => sdk.query(ops, sdk.orderBy("at"), ...(cursor ? [sdk.startAfter(cursor)] : []), sdk.limit(PAGE));

  // Everything already there.
  for (;;) {
    const page = await sdk.getDocsFromServer(after());
    for (const d of page.docs) log.push(parse(d));
    cursor = page.docs.at(-1) ?? cursor;
    if (page.docs.length < PAGE) break;
  }
  view = log.book();
  onBook(view, null);
  let titled = meta.data().title, typing = 0;
  onTitle?.(titled);

  const listen = () => {
    off = sdk.onSnapshot(after(), { includeMetadataChanges: true }, (snap) => {
      // Only a settled answer has every change in its true order.
      if (stopped || snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
      const fresh = snap.docs.filter((d) => !log.has(d.id));
      if (fresh.length) {
        flush?.();
        const remote = [];
        for (const d of fresh) {
          const entry = parse(d), steps = log.push(entry);
          if (entry.client === clientId) pending = pending.filter((p) => p.id !== entry.id); else remote.push(...steps);
        }
        view = log.view(pending);
        onBook(view, remote);
      }
      if (snap.docs.length >= PAGE) { cursor = snap.docs.at(-1); off(); listen(); }
    }, (error) => onError?.(error));
  };
  listen();

  // ----- who is here -----
  let spot = { tab: "first", r: 0, c: 0 }, told = 0, wait = 0;
  const me = sheetAt(client, space, id, "presence", uid);
  const tell = () => {
    clearTimeout(wait); if (stopped) return;
    told = Date.now();
    sdk.setDoc(me, { name: name.slice(0, 120) || "Someone", ...spot, at: sdk.serverTimestamp() }).catch(() => {});
  };
  let others = [];
  const report = () => onPeople?.(others.filter((p) => Date.now() - p.at < AWAY));
  offs.push(sdk.onSnapshot(sdk.query(under(client, space, id, "presence"), sdk.limit(50)), (snap) => {
    others = snap.docs.filter((d) => d.id !== uid).map((d) => { const p = d.data({ serverTimestamps: "estimate" }); return { uid: d.id, name: p.name, tab: p.tab, r: p.r, c: p.c, at: p.at?.toMillis?.() ?? Date.now() }; });
    report();
  }, () => {}));
  offs.push(sdk.onSnapshot(sheetAt(client, space, id), (snap) => {
    if (stopped || snap.metadata.fromCache) return;
    if (!snap.exists()) return onEnded?.();
    if (!snap.metadata.hasPendingWrites && snap.data().title !== titled) { titled = snap.data().title; onTitle?.(titled); }
  }, (error) => onError?.(error)));
  const beat = setInterval(() => { tell(); report(); }, BEAT);
  tell();

  return {
    /** Sends what changed between what was last shown and `book`. */
    send(book) {
      if (stopped) return 0;
      const groups = chunk(diffBooks(view, book));
      for (const steps of groups) {
        const entry = { id: crypto.randomUUID(), client: clientId, seen: log.last(), steps };
        pending.push(entry);
        sdk.setDoc(sdk.doc(ops, entry.id), { by: uid, at: sdk.serverTimestamp(), data: JSON.stringify({ client: clientId, seen: entry.seen, steps }) }).catch((error) => onError?.(error));
      }
      view = book;
      return groups.length;
    },
    /** A new name for the sheet, sent once the typing pauses. */
    rename(title) {
      clearTimeout(typing);
      typing = setTimeout(() => {
        const next = title.trim().slice(0, 120) || "Untitled sheet";
        if (stopped || next === titled) return;
        titled = next;
        sdk.updateDoc(sheetAt(client, space, id), { title: next }).catch((error) => onError?.(error));
      }, 800);
    },
    here(tab, r, c) {
      if (spot.tab === tab && spot.r === r && spot.c === c) return;
      spot = { tab, r, c };
      clearTimeout(wait); wait = setTimeout(tell, Math.max(0, 800 - (Date.now() - told)));
    },
    /** True when everything sent has been confirmed. */
    settled: () => !pending.length && !stopped,
    stop() {
      if (stopped) return;
      stopped = true; clearTimeout(wait); clearInterval(beat); off?.(); offs.forEach((u) => u());
      const batch = sdk.writeBatch(client.db); batch.delete(me); batch.commit().catch(() => {});
    },
  };
}
