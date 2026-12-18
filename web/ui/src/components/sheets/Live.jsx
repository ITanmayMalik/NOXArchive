import { useEffect, useRef, useState } from "react";
import Modal from "../docs/Modal.jsx";
import { joinSheet, shareSheet, listShared, unshareSheet } from "../../pages/sheets/collab/live.js";
import { contentMark } from "../../pages/sheets/collab/ops.js";
import { cellName } from "../../pages/sheets/formula.js";
import { toWorkbook } from "../../pages/sheets/workbook.js";
import { getWorkspace, update, useWorkspace } from "../../core/workspace.js";
import { firebaseClient } from "../../../../dist/features/cloud/firebase-client.js";
import { signedInAccount } from "../../../../dist/features/cloud/account-session.js";

const account = async () => {
  const client = await firebaseClient(), uid = client.auth.currentUser?.uid;
  return uid ? { sdk: client.sdk, db: client.db, uid } : null;
};
const myName = () => getWorkspace().profile?.displayName || signedInAccount()?.username || "Someone";
const why = (error) => (error?.code === "permission-denied" ? "You no longer have access to this shared sheet." : error?.message || "Could not connect.");

/** Re-renders when an account signs in or out. */
function useSignedIn() {
  const [, again] = useState(0);
  useEffect(() => {
    const on = () => again((n) => n + 1);
    window.addEventListener("nox-signed-in", on);
    return () => window.removeEventListener("nox-signed-in", on);
  }, []);
  return !!signedInAccount();
}

/**
 * Connects an open sheet to its shared copy. `book()` reads the editor's tabs, `apply(book, remoteSteps)` shows someone
 * else's changes, `saved()` asks for a local save.
 */
export function useLive({ note, book, apply, saved, titled }) {
  const link = note.live, signedIn = useSignedIn();
  const [state, setState] = useState({ kind: link ? "connecting" : "off", text: "" }), [people, setPeople] = useState([]);
  const [round, setRound] = useState(0);
  const session = useRef(null), applying = useRef(false), queued = useRef(false), calls = useRef({});
  calls.current = { book, apply, saved, titled };

  const send = () => { queued.current = false; if (!applying.current) session.current?.send(calls.current.book()); };
  useEffect(() => {
    if (!link) { setState({ kind: "off", text: "" }); setPeople([]); return undefined; }
    if (!signedIn) { setState({ kind: "away", text: "Sign in to share changes" }); return undefined; }
    let gone = false, joined = null;
    setState({ kind: "connecting", text: "Connecting…" });
    const drop = (text) => { joined?.stop(); if (session.current === joined) session.current = null; setPeople([]); setState({ kind: "away", text }); };
    (async () => {
      const client = await account();
      if (!client || gone) { if (!gone) setState({ kind: "away", text: "Sign in to share changes" }); return; }
      joined = await joinSheet(client, link.spaceId, link.sheetId, {
        name: myName(),
        flush: send,
        onBook: (next, remote) => {
          if (gone) return;
          if (remote === null) keepOfflineEdits(note.id, calls.current.book(), next);
          applying.current = true;
          try { if (remote === null || remote.length) calls.current.apply(next, remote); } finally { applying.current = false; }
          calls.current.saved();
        },
        onTitle: (title) => !gone && calls.current.titled(title),
        onPeople: (list) => !gone && setPeople(list),
        onError: (error) => !gone && drop(why(error)),
        onStale: () => !gone && setRound((n) => n + 1),
        onEnded: () => { if (gone) return; drop("Sharing was stopped"); forget(note.id); },
      });
      if (gone) { joined.stop(); return; }
      session.current = joined;
      setState({ kind: "on", text: "Live" });
    })().catch((error) => { if (gone) return; drop(why(error)); if (error.ended) forget(note.id); });
    const bye = () => joined?.stop();
    window.addEventListener("pagehide", bye);
    return () => { gone = true; window.removeEventListener("pagehide", bye); send(); joined?.stop(); session.current = null; };
  }, [link?.sheetId, signedIn, round]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    state, people,
    /** Call after any local edit; several made together are sent as one. */
    changed() { if (!applying.current && session.current && !queued.current) { queued.current = true; queueMicrotask(send); } },
    rename: (title) => session.current?.rename(title),
    here: (tab, r, c) => session.current?.here(tab, r, c),
    /** The mark to store with the note, or the old one while changes are still on their way. */
    mark: (payload, previous) => (session.current?.settled() ? contentMark(payload) : previous),
  };
}

/** Edits made while the shared copy was out of reach are kept as a separate sheet before it is shown. */
function keepOfflineEdits(noteId, local, shared) {
  const note = getWorkspace().notes.find((n) => n.id === noteId), was = note?.live?.mark;
  if (!was) return;
  const mine = toWorkbook(local);
  if (contentMark(mine) === was || contentMark(mine) === contentMark(toWorkbook(shared))) return;
  const id = crypto.randomUUID();
  update((w) => { w.notes.push({ ...structuredClone(note), id, clientMutationId: id, live: undefined, title: `${note.title || "Untitled sheet"} (my copy)`.slice(0, 120), rows: mine.rows, sheet: mine.sheet, createdAt: Date.now(), updatedAt: Date.now() }); });
}
const forget = (noteId) => update((w) => { const n = w.notes.find((x) => x.id === noteId); if (n) delete n.live; });

/** Other people's cells, drawn over the grid. */
export function Peers({ people, tabId, view }) {
  if (!view) return null;
  return people.filter((p) => p.tab === tabId).map((p) => {
    const left = view.colX[p.c], width = view.colX[p.c + 1] - left, top = view.rowTop(p.r);
    return width > 0 && Number.isFinite(top) ? <div key={p.uid} className="sx-peer" style={{ left, top, width }}><span>{p.name}</span></div> : null;
  });
}

function ShareDialog({ note, book, onClose }) {
  const projects = useWorkspace((s) => s.projects).filter((p) => p.cloudSpaceId);
  const [pick, setPick] = useState(projects.find((p) => p.id === note.project)?.id ?? projects[0]?.id ?? ""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const share = async (e) => {
    e.preventDefault(); const project = projects.find((p) => p.id === pick); if (!project) return;
    setBusy(true); setError("");
    try {
      const client = await account(); if (!client) throw Error("Sign in first.");
      const tabs = book(), sheetId = await shareSheet(client, project.cloudSpaceId, note.title || "Untitled sheet", tabs);
      update((w) => { const n = w.notes.find((x) => x.id === note.id); n.project = project.id; n.live = { spaceId: project.cloudSpaceId, sheetId, mark: contentMark(toWorkbook(tabs)) }; });
      onClose();
    } catch (failure) { setError(why(failure)); setBusy(false); }
  };
  return <Modal title="Edit together" onClose={onClose} busy={busy}><form className="sx-form" onSubmit={share}>
    {!signedInAccount() ? <>
      <p><strong>Saved only on this device.</strong> Guest spreadsheets live only in this browser’s local storage, so nobody else can open a local share link.</p>
      <p className="muted">Create a free account to store and collaborate across devices, or export a CSV file from the toolbar.</p>
    </> : !projects.length ? <p>Invite someone to one of your projects first. Everyone in that project can then edit this sheet with you.</p> : <>
      <p className="muted">Everyone in the project can open and edit this sheet at the same time.</p>
      <label>Project<select value={pick} onChange={(e) => setPick(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>}
    {error && <p role="alert">{error}</p>}
    <div className="sx-form-row"><button type="button" className="button secondary" onClick={onClose}>Cancel</button>
      {!signedInAccount()
        ? <a className="button primary" href="/signup">Create free account</a>
        : <button type="submit" className="button primary" disabled={busy || !pick}>{busy ? "Sharing…" : "Share"}</button>}
    </div>
  </form></Modal>;
}

/** The header button: share the sheet, or see who is in it and stop. */
export function LiveMenu({ note, live, book }) {
  const [dialog, setDialog] = useState(false), [error, setError] = useState("");
  if (!note.live) return <>
    <button type="button" className="doc-save-button sx-share" onClick={() => setDialog(true)}>Share</button>
    {dialog && <ShareDialog note={note} book={book} onClose={() => setDialog(false)} />}
  </>;
  const stop = async () => {
    setError("");
    try { const client = await account(); if (!client) throw Error("Sign in first."); await unshareSheet(client, note.live.spaceId, note.live.sheetId); forget(note.id); }
    catch (failure) { setError(failure?.code === "permission-denied" ? "Only the person who shared it, or the project owner, can stop sharing." : why(failure)); }
  };
  return <details className="sx-menu sx-export sx-live" data-state={live.state.kind}><summary>{live.state.kind === "on" ? (live.people.length ? `${live.people.length + 1} here` : "Live") : live.state.text}</summary><div className="sx-menu-panel">
    {live.people.map((p) => <p key={p.uid}>{p.name} · {cellName(p.r, p.c)}</p>)}
    {!live.people.length && <p>{live.state.kind === "on" ? "Nobody else is here." : "Changes made now stay on this device."}</p>}
    <button type="button" onClick={() => void stop()}>Stop sharing</button>
    <button type="button" onClick={() => forget(note.id)}>Keep my own copy and leave</button>
    {error && <p role="alert">{error}</p>}
  </div></details>;
}

/** Sheets shared with your projects that are not in your library yet. */
export function SharedSheets({ onOpen }) {
  const signedIn = useSignedIn(), projects = useWorkspace((s) => s.projects), notes = useWorkspace((s) => s.notes);
  const spaces = projects.filter((p) => p.cloudSpaceId), key = spaces.map((p) => p.cloudSpaceId).join();
  const [found, setFound] = useState([]);
  useEffect(() => {
    let gone = false;
    if (!signedIn || !key) { setFound([]); return undefined; }
    (async () => {
      const client = await account(); if (!client) return;
      const lists = await Promise.all(spaces.slice(0, 20).map((p) => listShared(client, p.cloudSpaceId).then((list) => list.map((s) => ({ ...s, project: p })), () => [])));
      if (!gone) setFound(lists.flat());
    })().catch(() => {});
    return () => { gone = true; };
  }, [signedIn, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = new Set(notes.map((n) => n.live?.sheetId)), fresh = found.filter((s) => !mine.has(s.id));
  if (!fresh.length) return null;
  const add = (s) => {
    const id = crypto.randomUUID();
    update((w) => { w.notes.push({ id, clientMutationId: id, project: s.project.id, kind: "sheet", author: myName(), title: s.title, body: "", rows: [], sheet: { v: 1 }, live: { spaceId: s.project.cloudSpaceId, sheetId: s.id }, createdAt: Date.now(), updatedAt: Date.now() }); });
    onOpen(id);
  };
  return <section className="sx-shared" aria-label="Shared with your projects"><h2>Shared with your projects</h2>
    {fresh.map((s) => <button key={s.id} type="button" className="button secondary" onClick={() => add(s)}>{s.title} · {s.project.name}</button>)}
  </section>;
}
