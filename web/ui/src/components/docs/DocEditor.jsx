import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { Breadcrumbs, NoteDialog } from "./NoteDialog.jsx";
import { createEditorCore } from "../../pages/docs/editor-core.js";
import Select from "../Select.jsx";
import SizeStepper from "../SizeStepper.jsx";
import Pages from "./Pages.jsx";
import { attachBlocks } from "../../pages/docs/blocks.js";
import { IMAGE_ACCEPT } from "../../pages/docs/image-compress.js";
import { pageSetup } from "../../pages/docs/pagination.js";
import CodeBlocks, { useZoom, ZOOMS, PAGE } from "./CodeBlocks.jsx";
import { sanitizeDocumentHtml, plainDocumentHtml, squeezeBlankLines } from "../../../../dist/features/documents-sanitize.js";
import { DOC_FONTS } from "../../../../dist/features/document-fonts.js";
import { assertNoteCapacity, currentPlan } from "../../../../dist/features/plans.js";
import { addVersion, isDue } from "../../../../dist/features/doc-versions.js";
import FileIcon from "./FileIcon.jsx";
import ColorPicker, { NAMED } from "../sheets/ColorPicker.jsx";
import VersionsDialog, { versionHtml, historyPlan } from "./VersionsDialog.jsx";
import { bindNoteComments } from "../../../../dist/features/note-comments.js";
import { bindDocumentCommands } from "../../../../dist/features/document-commands.js";
import { voiceSupported, bindVoiceTyping } from "../../../../dist/features/voice-typing.js";
import { signedInAccount } from "../../../../dist/features/cloud/account-session.js";
import { canPerform } from "../../../../dist/features/project-roles.js";
import { mentionMembers, selfMentionNames } from "../../pages/chats/logic.js";
import { getWorkspace, update, useWorkspace } from "../../core/workspace.js";
import { exportText } from "../../pages/docs/export.js";
import { editorTitle, TITLE_MAX } from "../../pages/docs/library.js";
import TitleInput from "./TitleInput.jsx";
import Glyph from "./glyphs.jsx";
import { rowsToCsv } from "../../pages/docs/import.js";
import { useEditorView, NavToggle } from "./focus.jsx";

const BLOCK_STYLES = [["p", "Body text"], ["h1", "Title"], ["h2", "Heading 1"], ["h3", "Heading 2"], ["blockquote", "Quote"], ["pre", "Code"]].map(([value, label]) => ({ value, label }));
const FONT_OPTIONS = [...DOC_FONTS].sort((a, b) => a.label.localeCompare(b.label)).map((f) => ({ value: f.id, label: f.label, style: { fontFamily: f.stack } }));

/** Records the document (or an earlier state of it) in its history. */
function keepVersion(draft, noteId, source) {
  return addVersion(draft.notes, noteId, source, { by: draft.profile?.displayName || "You", planId: historyPlan() });
}
const closeMenus = (root) => root?.querySelectorAll(".doc-menu[open],.doc-compact-more[open],.sx-paint[open]").forEach((m) => (m.open = false));

function Menu({ label, actions, extra, run }) {
  return <details className="doc-menu"><summary>{label}</summary><div className="doc-menu-panel">{actions.map(([a, n, cls]) => <button key={a} type="button" className={cls} data-doc-action={a} onClick={() => run(a)}>{n}</button>)}{extra}</div></details>;
}
function Group({ name, kind = "", children }) { return <div className={`doc-format-group ${kind}`} role="group" aria-label={name}>{children}</div>; }
function Tool({ run, action, label, glyph, pressed, disabled, children }) {
  return <button type="button" className="doc-tool" data-doc-action={action} title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={() => run(action)}>{glyph ? <Glyph name={glyph} /> : children}</button>;
}

export default function DocEditor({ note, onBack }) {
  return note.kind === "sheet" ? <SheetView note={note} onBack={onBack} /> : <RichView note={note} onBack={onBack} />;
}

function Crumbs({ note }) {
  const project = useWorkspace((s) => s.projects.find((p) => p.id === note.project));
  return <Breadcrumbs className="doc-breadcrumb" items={[{ label: "Docs", href: "/docs" }, ...(note.project ? [{ label: project?.name || "Project", href: `/project/${encodeURIComponent(note.project)}/docs` }] : []), { label: note.project ? "Note" : "Personal document" }]} />;
}
function SheetView({ note, onBack }) {
  const [navOpen, toggleNav] = useEditorView();
  const [dialog, setDialog] = useState(null), title = editorTitle(note), [head = [], ...body] = note.rows || [];
  const width = Math.max(head.length, ...body.map((r) => r.length), 1), pad = (r) => Array.from({ length: width }, (_, i) => r[i] ?? "");
  const csv = () => { const url = URL.createObjectURL(new Blob([rowsToCsv(note.rows || [])], { type: "text/csv" })), a = document.createElement("a"); a.href = url; a.download = `${title.replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0, 50)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return (
    <section className="docs-app" data-note={note.id}>
      <header className="doc-header"><NavToggle open={navOpen} onToggle={toggleNav} /><a className="doc-file-mark" href="/docs" aria-label="Back to documents" onClick={(e) => { e.preventDefault(); onBack(); }}><FileIcon /></a>
        <div className="doc-identity"><Crumbs note={note} /><h1>{title}</h1></div>
        <div className="doc-header-actions"><button className="button secondary" onClick={() => setDialog({ type: "rename", id: note.id })}>Rename</button><button className="doc-save-button" type="button" onClick={csv}>Export CSV</button></div></header>
      <div className="doc-recovery-notice" role="status">Sheet preview · read-only · {body.length} rows. The sheet editor is coming soon.</div>
      <div className="doc-sheet-preview" tabIndex={0} role="region" aria-label={`${title} sheet preview`}><table><caption className="sr-only">{title}</caption><thead><tr>{pad(head).map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead><tbody>{body.map((r, i) => <tr key={i}>{pad(r).map((c, j) => <td key={j} title={c}>{c}</td>)}</tr>)}</tbody></table></div>
      {dialog && <NoteDialog dialog={dialog} setDialog={setDialog} />}
    </section>
  );
}

function RichView({ note, onBack }) {
  const [navOpen, toggleNav] = useEditorView();
  const rootRef = useRef(null), editorRef = useRef(null), core = useRef(null), utilDialog = useRef(null), lastSaved = useRef({ html: note.html || "", body: note.body || "" });
  const starred = useWorkspace((s) => !!s.starred?.some((i) => i.kind === "note" && i.id === note.id));
  const commentList = useWorkspace((s) => s.notes.find((n) => n.id === note.id)?.comments), commentCount = commentList || [];
  const [st, setSt] = useState({ pressed: {}, block: "p", font: "sans", size: "12", words: 0, chars: 0, empty: true, headings: [], canUndo: false, canRedo: false });
  const [saveText, setSaveText] = useState("Saved on this browser"), [message, setMessage] = useState(""), [zoom, setZoom] = useState("100"), [outline, setOutline] = useState(() => matchMedia("(min-width:1100px)").matches);
  const [writing, setWriting] = useState(false), [util, setUtil] = useState(null), [noteDialog, setNoteDialog] = useState(null), [compact, setCompact] = useState(() => matchMedia("(max-width:600px)").matches);
  const [commentsOpen, setCommentsOpen] = useState(false), [history, setHistory] = useState(false);
  const initial = useMemo(() => { try { return note.html ? sanitizeDocumentHtml(note.html) : plainDocumentHtml(note.body); } catch { return plainDocumentHtml(note.body); } }, [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = editorTitle(note);
  const rename = (name) => update((d) => { const n = d.notes.find((x) => x.id === note.id); if (n) { n.title = name; n.updatedAt = Date.now(); } });
  // Hands signed-in text to the device's share sheet or clipboard; warns guests that local links cannot open elsewhere.
  const share = async () => {
    if (!signedInAccount()) {
      setUtil({ type: "guest-share" });
      return;
    }
    const text = editorRef.current?.innerText || "";
    try {
      if (navigator.share) return await navigator.share({ title, text });
      await navigator.clipboard.writeText(`${title}\n\n${text}`);
      setMessage("Copied to share.");
    } catch (error) { if (error?.name !== "AbortError") setMessage("This could not be shared here."); }
  };
  const copyPlainText = async () => {
    const text = editorRef.current?.innerText || "";
    try { await navigator.clipboard.writeText(`${title}\n\n${text}`); setMessage("Plain text copied to clipboard."); }
    catch { setMessage("Could not copy text here."); }
    utilDialog.current?.close();
  };
  useEffect(() => { if (!/^(Document (is already )?saved|Copied to share)/i.test(message)) return; const timer = setTimeout(() => setMessage(""), 2000); return () => clearTimeout(timer); }, [message]);
  const areaRef = useRef(null), imageInput = useRef(null);
  // Phones keep one continuous column; a Letter page would be too small to read there.
  const paged = !compact, [layout, setLayout] = useState(""), scale = useZoom(zoom, areaRef, paged);
  const setup = useWorkspace((s) => s.notes.find((n) => n.id === note.id)?.pageSetup), [draft, setDraft] = useState(() => pageSetup());
  const editLayout = () => { setDraft(pageSetup(getWorkspace().notes.find((n) => n.id === note.id)?.pageSetup)); setUtil({ type: "layout" }); };
  const saveLayout = () => {
    update((d) => { const n = d.notes.find((x) => x.id === note.id); if (n) { n.pageSetup = pageSetup(draft); n.updatedAt = Date.now(); } });
    utilDialog.current.close();
  };

  useEffect(() => { const m = matchMedia("(max-width:600px)"), f = () => setCompact(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  useLayoutEffect(() => { const root = rootRef.current, tb = root.querySelector(".doc-toolbar"), f = () => root.style.setProperty("--doc-toolbar-height", `${tb.offsetHeight}px`); const o = new ResizeObserver(f); o.observe(tb); f(); return () => o.disconnect(); }, []);
  useEffect(() => { if (util) utilDialog.current?.showModal(); }, [util]);
  useEffect(() => bindVoiceTyping({ onNotice: setMessage }), []);
  // The comments binder opens and closes the panel itself; follow it so a re-render cannot undo that.
  // On a wide screen comments sit beside the page from the start, as headings do on the other side.
  useEffect(() => { if (!matchMedia("(min-width:1360px)").matches) return; const timer = setTimeout(() => { if (rootRef.current?.querySelector("#note-comments")?.hidden) rootRef.current.querySelector('[data-comment-action="toggle"]')?.click(); }, 300); return () => clearTimeout(timer); }, [note.id]);
  useEffect(() => { const panel = rootRef.current.querySelector("#note-comments"), sync = () => setCommentsOpen(!panel.hidden); const o = new MutationObserver(sync); o.observe(panel, { attributes: true, attributeFilter: ["hidden"] }); return () => o.disconnect(); }, []);

  useEffect(() => {
    const editor = editorRef.current, root = rootRef.current;
    let edited = false;
    const save = ({ html, body }) => {
      const prev = getWorkspace().notes.find((n) => n.id === note.id); if (!prev) return false;
      assertNoteCapacity(prev, { ...prev, html, body });
      lastSaved.current = { html, body };
      update((d) => {
        const n = d.notes.find((x) => x.id === note.id);
        if (n.html !== html || n.body !== body) { edited = true; if (isDue(n)) keepVersion(d, n.id, { ...n }); } // the state before this burst of editing
        n.html = html; n.body = body; n.updatedAt = Date.now(); n.editedBy = d.profile?.displayName || "You";
      }); return true;
    };
    let comments = null;
    const c = createEditorCore({ editor, save, onStatus: setMessage, onState: setSt, onSaveState: (s) => setSaveText({ saving: "Saving…", saved: "Saved on this browser", error: "Not saved · Choose Save note to retry" }[s]), onChange: () => comments?.refresh() });
    core.current = c;
    // A new page is its own document in the same project, linked from here.
    const newPage = () => {
      const id = crypto.randomUUID();
      update((d) => { d.notes.push({ id, clientMutationId: id, project: note.project || "", author: d.profile?.displayName || "You", title: "Untitled page", body: "", createdAt: Date.now(), updatedAt: Date.now() }); });
      return { url: `${location.origin}/note/${id}`, title: "Untitled page" };
    };
    const detachBlocks = attachBlocks({ editor, core: c, pickImage: () => imageInput.current.click(), newPage });
    // A document blown up by the old "Clear formatting" bug is shown repaired; keep it that way.
    if (note.html ? squeezeBlankLines(note.html) !== note.html : /\n{16,}/.test(note.body || "")) c.changed();
    // Comments: legacy binder works on a private copy of the note and writes thread changes back to the workspace.
    const local = structuredClone(getWorkspace().notes.find((n) => n.id === note.id));
    comments = bindNoteComments({ root, editor, note: local, flush: () => c.saveNow(), onNotice: setMessage,
      selfNames: selfMentionNames(getWorkspace(), signedInAccount()),
      getMembers: () => (note.project ? mentionMembers(getWorkspace(), note.project, { selfName: getWorkspace().profile?.displayName || "You" }) : []),
      canEveryone: () => {
        const ws = getWorkspace(), proj = ws.projects.find((p) => p.id === note.project), acc = signedInAccount(), plan = currentPlan();
        return !!proj && !!acc && (plan.priceCents || 0) > 0 && (canPerform(proj, ws.profile?.displayName || "You", "mentionEveryone") || canPerform(proj, "You", "mentionEveryone"));
      },
      save: () => { update((d) => { const n = d.notes.find((x) => x.id === note.id); if (n) n.comments = structuredClone(local.comments || []); }); return true; } });
    const blocks = bindDocumentCommands({ root, editor, note: local, getRange: c.selectionRange, selectRange: c.selectRange, command: (a) => c.command(a), paragraph: c.paragraph, changed: c.changed, saveNow: () => c.saveNow(), onStatus: setMessage });
    const click = (e) => { // legacy menus close on outside click
      const active = e.target.closest(".doc-menu,.doc-compact-more,.sx-paint");
      root.querySelectorAll(".doc-menu[open],.doc-compact-more[open],.sx-paint[open]").forEach((m) => { if (m !== active) m.open = false; });
    };
    const esc = (e) => { if (e.key === "Escape") closeMenus(root); };
    root.addEventListener("click", click); root.addEventListener("keydown", esc);
    return () => { root.removeEventListener("click", click); root.removeEventListener("keydown", esc); blocks(); detachBlocks(); comments.cleanup(); c.destroy(); if (edited) update((draft) => { const n = draft.notes.find((x) => x.id === note.id); if (n) keepVersion(draft, n.id, { ...n }); }); };
  }, [note.id]);

  useEffect(() => {
    const nextHtml = note.html || "", nextBody = note.body || "";
    if (nextHtml === lastSaved.current.html && nextBody === lastSaved.current.body) return;
    lastSaved.current = { html: nextHtml, body: nextBody };
    let safe = "";
    try { safe = nextHtml ? sanitizeDocumentHtml(nextHtml) : plainDocumentHtml(nextBody); } catch { safe = plainDocumentHtml(nextBody); }
    core.current?.applyExternal?.(safe);
  }, [note.id, note.html, note.body]);

  const keepCurrent = () => {
    core.current.saveNow();
    let kept = null;
    update((d) => { const n = d.notes.find((x) => x.id === note.id); if (n) kept = keepVersion(d, n.id, { ...n }); });
    return !!kept;
  };
  /** Puts an old version back. The current text is kept first, so nothing is lost. @returns {string} Why not, or "". */
  const restore = (version) => {
    if (!core.current.saveNow()) return "Save the current document before restoring.";
    const now = getWorkspace().notes.find((n) => n.id === note.id), html = versionHtml(version);
    const probe = document.createElement("div"); probe.innerHTML = html;
    try { assertNoteCapacity(now, { ...now, html, body: probe.textContent }); } catch (error) { return error.message; }
    keepCurrent();
    if (!core.current.replace(html)) return "The version could not be saved.";
    keepCurrent();
    setMessage("Earlier version restored.");
    return "";
  };
  const run = (a, v) => {
    closeMenus(rootRef.current);
    const c = core.current, ed = editorRef.current;
    if (a === "start-writing") { setWriting(true); ed.focus(); }
    else if (a === "link") setUtil({ type: "link", text: c.selectionRange().toString() });
    else if (a === "outline") setOutline((v) => !v);
    else if (a === "zoom-reset") setZoom("100");
    else if (a === "code") c.command("block", "pre");
    else if (a === "versions") { c.saveNow(); setHistory(true); }
    else if (a === "download") exportText(title, ed.innerText);
    else if (a === "print") window.print();
    else if (a === "layout") editLayout();
    else if (a === "image") imageInput.current.click();
    else if (a === "word-count") setUtil({ type: "words" });
    else if (a === "shortcuts") setUtil({ type: "shortcuts" });
    else if (a === "about") setUtil({ type: "about" });
    else if (a === "close-dialog") utilDialog.current?.close();
    else c.command(a, v);
  };
  const toggleStar = () => update((d) => { d.starred ||= []; const i = d.starred.findIndex((s) => s.kind === "note" && s.id === note.id); if (i >= 0) d.starred.splice(i, 1); else d.starred.push({ kind: "note", id: note.id }); });
  const applyLink = () => {
    const url = rootRef.current.querySelector("#doc-link-url").value.trim(), text = rootRef.current.querySelector("#doc-link-text").value.trim();
    utilDialog.current.close();
    if (!core.current.insertLink(url, text)) { setUtil({ type: "link", text, error: "Enter link text and an http, https or email address." }); }
  };
  const paint = (action, value) => core.current.command(action, NAMED[action === "color" ? "fg" : "bg"][value] ?? value);
  const secondary = <>
    <Group name="Paragraph alignment" kind="doc-secondary-format"><Tool run={run} action="align-left" label="Align left" glyph="align-left" /><Tool run={run} action="align-center" label="Align center" glyph="align-center" /><Tool run={run} action="align-right" label="Align right" glyph="align-right" /><Tool run={run} action="align-justify" label="Justify" glyph="align-justify" /></Group>
    <Group name="Line spacing" kind="doc-secondary-format"><Select label="Line spacing" value={st.line || ""} onChange={(v) => run("line", v)} options={[{ value: "", label: "Spacing" }, { value: "100", label: "Single" }, { value: "115", label: "1.15" }, { value: "150", label: "1.5" }, { value: "200", label: "Double" }]} /></Group>
    <Group name="Lists" kind="doc-secondary-format"><Tool run={run} action="bullets" label="Bulleted list" glyph="bullets" /><Tool run={run} action="numbers" label="Numbered list" glyph="numbers" /><Tool run={run} action="outdent" label="Decrease indent" glyph="outdent" /><Tool run={run} action="indent" label="Increase indent" glyph="indent" /></Group>
    <Group name="Insert" kind="doc-secondary-format"><Tool run={run} action="link" label="Insert link" glyph="link" /><Tool run={run} action="image" label="Insert image" glyph="image" /></Group>
    <Group name="Clear" kind="doc-secondary-format"><Tool run={run} action="clear" label="Clear formatting" glyph="clear" /></Group></>;
  const project = useWorkspace((s) => s.projects.find((p) => p.id === note.project));

  return (
    <section ref={rootRef} className={`docs-app${writing ? " is-writing" : ""}${commentsOpen ? " comments-open" : ""}`} data-note={note.id} onMouseDown={(e) => { if (e.target.closest(".doc-toolbar button")) e.preventDefault(); }}>
      <header className="doc-header"><NavToggle open={navOpen} onToggle={toggleNav} /><a className="doc-file-mark" href={note.project ? `/project/${encodeURIComponent(note.project)}/docs` : "/docs"} aria-label="Back to documents" onClick={(e) => { if (!note.project) { e.preventDefault(); onBack(); } }}><FileIcon /></a>
        <div className="doc-identity"><Crumbs note={note} /><h1><TitleInput id="doc-title" label="Document name" placeholder="Untitled document" maxLength={TITLE_MAX} value={title} onChange={rename} /></h1><div className="doc-menus">
          <Menu run={run} label="File" actions={[["save", "Save note"], ["versions", "Version history…"], ["download", "Download text (.txt)"], ["print", "Print"], ["about", "About this editor"]]} extra={<>
            <button type="button" onClick={() => { closeMenus(rootRef.current); document.getElementById("doc-title")?.select(); }}>Rename document</button>
            <button type="button" onClick={() => { closeMenus(rootRef.current); setNoteDialog({ type: "move", id: note.id }); }}>Move to project…</button>
            <button type="button" className="danger" onClick={() => { closeMenus(rootRef.current); setNoteDialog({ type: "delete", id: note.id }); }}>Delete document…</button></>} />
          <Menu run={run} label="Edit" actions={[["undo", "Undo"], ["redo", "Redo"], ["select-all", "Select all"], ["shortcuts", "Keyboard shortcuts"]]} />
          <Menu run={run} label="View" actions={[["outline", "Show / hide document outline"], ["zoom-reset", "Reset zoom"], ["word-count", "Word count"]]} extra={<div className="doc-menu-setting">Zoom<Select id="doc-zoom" label="Zoom level" value={zoom} onChange={setZoom} options={ZOOMS} /></div>} />
          <Menu run={run} label="Insert" actions={[["link", "Link"], ["bullets", "Bulleted list"], ["numbers", "Numbered list"], ["image", "Image…"], ["code", "Code block"], ["layout", "Header, footer & page numbers…"]]} />
          <Menu run={run} label="Format" actions={[["bold", "Bold"], ["italic", "Italic"], ["underline", "Underline"], ["strike", "Strikethrough"], ["align-justify", "Justify"], ["indent", "Increase indent"], ["outdent", "Decrease indent"], ["clear", "Clear formatting"]]} />
        </div></div>
        <div className="doc-header-actions"><span id="doc-save-status" data-account-sync-label role="status" aria-live="polite">{saveText}</span>
          <button className="item-star" data-action="toggle-star" data-kind="note" aria-label={`${starred ? "Unstar" : "Star"} note`} aria-pressed={starred} title="Star note" onClick={toggleStar}><Icon name="star" /></button>
          <button className="doc-comments-button" type="button" data-comment-action="toggle" aria-controls="note-comments" aria-expanded={commentsOpen}><span id="doc-comments-label"></span></button>
          <button className="doc-save-button" type="button" onClick={() => void share()}>Share</button>
          <details className="doc-export"><summary className="doc-save-button">Export</summary><div className="doc-export-panel">
            <button type="button" onClick={(e) => { e.currentTarget.closest("details").open = false; run("download"); }}>Text (.txt)</button>
            <button type="button" onClick={(e) => { e.currentTarget.closest("details").open = false; run("print"); }}>Print or save as PDF</button>
          </div></details>
          <button className="doc-save-button" type="button" data-doc-action="save" onClick={() => run("save")}>Save note</button></div>
      </header>
      <div className="doc-toolbar" role="toolbar" aria-label="Text formatting">
        <Group name="Dictation">{voiceSupported && <button type="button" className="voice-button doc-tool" data-voice-target="#note-body" aria-pressed="false" aria-label="Start voice typing" title="Voice typing"><Icon name="mic" /></button>}</Group>
        <Group name="History"><Tool run={run} action="undo" label="Undo (Ctrl+Z)" glyph="undo" disabled={!st.canUndo} /><Tool run={run} action="redo" label="Redo (Ctrl+Shift+Z)" glyph="redo" disabled={!st.canRedo} /><Tool run={run} action="print" label="Print (Ctrl+P)" glyph="print" /><Select label="Zoom" value={zoom} onChange={setZoom} options={ZOOMS} /></Group>
        <Group name="Text style">
          <Select id="doc-paragraph" label="Paragraph style" value={st.block} onChange={(v) => run("block", v)} options={BLOCK_STYLES} />
          </Group>
        <Group name="Font">
          <Select id="doc-font" className="doc-font-select" label="Font" value={st.font} onChange={(v) => run("font", v)} options={FONT_OPTIONS} /></Group>
        <Group name="Font size"><SizeStepper id="doc-size" value={st.size} min={5} max={75} onChange={(v) => run("size", v)} /></Group>
        <Group name="Text emphasis"><Tool run={run} action="bold" label="Bold (Ctrl+B)" pressed={!!st.pressed.bold}><strong>B</strong></Tool><Tool run={run} action="italic" label="Italic (Ctrl+I)" pressed={!!st.pressed.italic}><em>I</em></Tool><Tool run={run} action="underline" label="Underline (Ctrl+U)" pressed={!!st.pressed.underline}><u>U</u></Tool><Tool run={run} action="strike" label="Strikethrough" pressed={!!st.pressed.strike}><s>S</s></Tool><ColorPicker label="Text" value={st.color} onPick={(v) => paint("color", v)} /><ColorPicker label="Highlight" none="No highlight" value={st.highlight} onPick={(v) => paint("highlight", v)} /></Group>
        {!compact && secondary}
        <details className="doc-compact-more"><summary aria-label="More formatting" title="More formatting">···</summary><div className="doc-more-panel">{compact && secondary}</div></details>
      </div>
      <input ref={imageInput} type="file" accept={IMAGE_ACCEPT} multiple hidden aria-label="Choose images" onChange={(e) => { const files = [...e.target.files]; e.target.value = ""; void core.current.addImages(files); }} />
      {message && <div className="doc-recovery-notice doc-message" role="status"><span>{message}</span><button type="button" aria-label="Dismiss message" onClick={() => setMessage("")}><Icon name="close" /></button></div>}
      <div className="doc-workspace" id="doc-workspace">
        <aside className={`doc-outline${outline ? "" : " doc-outline-hidden"}`} aria-label="Document outline"><div className="doc-outline-title">Document outline</div><div id="doc-outline-items">
          {st.headings.length ? st.headings.map((h, i) => <button key={i} type="button" data-doc-outline={i} className={`outline-${h.tag}`} onClick={() => { editorRef.current.querySelectorAll("h1,h2,h3")[i]?.scrollIntoView({ block: "center", behavior: "smooth" }); editorRef.current.focus({ preventScroll: true }); }}>{h.text}</button>) : <p>Headings you add to the document will appear here.</p>}</div></aside>
        <div ref={areaRef} className={`doc-sheet-area${paged ? " is-paged" : ""}`} id="doc-sheet-area"><div className="doc-ruler" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span></div>
          <div className="doc-paper" style={zoom === "fit" || zoom === "fill" ? { zoom: scale, width: PAGE, maxWidth: "none" } : { zoom: scale }}><div ref={editorRef} id="note-body" role="textbox" aria-label="Note body" aria-multiline="true" contentEditable suppressContentEditableWarning spellCheck data-placeholder="Start writing…" dangerouslySetInnerHTML={{ __html: initial }} />
            <CodeBlocks editorRef={editorRef} version={st} moved={layout} />
            <Pages editorRef={editorRef} paged={paged} setup={setup} onLayout={setLayout} onEdit={editLayout} />
            <section className="doc-empty-hint" hidden={!st.empty || writing}><FileIcon /><h3>Your next idea starts here</h3><p>Write directly on the page. Type / to insert a block.</p><button type="button" className="doc-start-writing button primary" data-doc-action="start-writing" onClick={() => run("start-writing")}>Start writing</button></section></div>
          <div className="doc-page-caption">NOX Archive document · <span data-account-sync-label>{saveText}</span></div></div>
        <aside className="note-comments" id="note-comments" aria-label="Note comments" hidden={!commentsOpen}><header><div><h2>Comments <span id="note-comment-count">0</span></h2><p>Comments stay linked to the text you select.</p></div><button type="button" data-comment-action="close" aria-label="Close comments"><Icon name="close" /></button></header><div id="note-comment-list" aria-live="polite"></div><p id="note-comment-selection-help">Select text on the page, then choose <strong>+</strong> beside the selection.</p>
          <form id="note-comment-form" hidden><label htmlFor="note-comment-body">Add a comment</label><blockquote id="note-comment-quote" hidden></blockquote><button type="button" className="comment-clear" data-comment-action="clear" hidden>Cancel comment</button><textarea id="note-comment-body" rows={3} maxLength={2000} required placeholder="Write a comment…"></textarea><div className="comment-compose-footer"><small>Saved in this browser</small><button type="submit" className="comment-primary">Post comment</button></div><p id="note-comment-error" role="status"></p></form></aside>
      </div>
      <footer className="doc-statusbar"><span id="doc-word-count">{st.words} {st.words === 1 ? "word" : "words"} · {st.chars} characters</span><span>Editing</span></footer>
      <dialog className="doc-dialog" id="doc-dialog" ref={utilDialog} aria-labelledby="doc-dialog-title" onClose={() => setUtil(null)}><form method="dialog" onSubmit={(e) => e.preventDefault()}>
        <div className="doc-dialog-heading"><h2 id="doc-dialog-title">{{ link: "Insert link", words: "Word count", shortcuts: "Keyboard shortcuts", about: "About this document", layout: "Header, footer & page numbers", "guest-share": "Saved only on this device" }[util?.type]}</h2><button type="button" aria-label="Close dialog" onClick={() => run("close-dialog")}><Icon name="close" /></button></div>
        <div id="doc-dialog-content">
          {util?.type === "guest-share" && <>
            <p>This document is stored only in this browser. Anyone you send a link to will <strong>not</strong> be able to open your local guest data.</p>
            <p>Create a free account to sync and share work across devices.</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "12px" }}>
              <a className="button primary" href="/signup">Create free account</a>
              <button type="button" className="button secondary" onClick={() => void copyPlainText()}>Copy text only</button>
            </div>
          </>}
          {util?.type === "link" && <><label>Text<input id="doc-link-text" maxLength={500} defaultValue={util.text} placeholder="Text to display" autoFocus /></label><label>Link<input id="doc-link-url" type="url" placeholder="https://example.com" /></label><p id="doc-link-error" role="status">{util.error}</p><button type="button" className="doc-save-button" onClick={applyLink}>Apply link</button></>}
          {util?.type === "layout" && <>
            <label>Header<input maxLength={200} value={draft.header} placeholder="Shown at the top of every page" onChange={(e) => setDraft({ ...draft, header: e.target.value })} autoFocus /></label>
            <label>Footer<input maxLength={200} value={draft.footer} placeholder="Shown at the bottom of every page" onChange={(e) => setDraft({ ...draft, footer: e.target.value })} /></label>
            <p>Page numbers</p>
            <div className="doc-layout-numbers" role="group" aria-label="Page numbers">{[["none", "Off"], ["top-right", "Top right"], ["bottom-center", "Bottom centre"], ["bottom-right", "Bottom right"]].map(([id, label]) => <button key={id} type="button" aria-pressed={draft.numbers === id} onClick={() => setDraft({ ...draft, numbers: id })}>{label}</button>)}</div>
            <label className="doc-layout-check"><input type="checkbox" checked={draft.skipFirst} onChange={(e) => setDraft({ ...draft, skipFirst: e.target.checked })} />Leave the first page blank</label></>}
          {util?.type === "words" && <p>{st.words} {st.words === 1 ? "word" : "words"} · {st.chars} characters</p>}
          {util?.type === "shortcuts" && <><p><kbd>Ctrl / Cmd + B</kbd> Bold</p><p><kbd>Ctrl / Cmd + I</kbd> Italic</p><p><kbd>Ctrl / Cmd + U</kbd> Underline</p><p><kbd>Ctrl / Cmd + S</kbd> Save</p><p><kbd>Ctrl / Cmd + Z</kbd> Undo</p><p><kbd>Ctrl / Cmd + Shift + Z</kbd> Redo</p></>}
          {util?.type === "about" && <><p>Written by {note.author || "you"}. This is a NOX Archive document.</p><p>Guest documents stay on this browser. Sign in to sync your account documents between web and Android.</p></>}
        </div>
        <div className="doc-dialog-actions"><button type="button" onClick={() => run("close-dialog")}>Close</button>{util?.type === "layout" && <button type="button" onClick={saveLayout}>Apply</button>}</div></form></dialog>
      {history && <VersionsDialog noteId={note.id} onRestore={restore} onKeep={keepCurrent} onClose={() => setHistory(false)} />}
      {noteDialog && <NoteDialog dialog={noteDialog} setDialog={setNoteDialog} onDeleted={onBack} />}
    </section>
  );
}
