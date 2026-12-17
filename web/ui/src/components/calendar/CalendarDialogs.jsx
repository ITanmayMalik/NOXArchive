import { useState } from "react";
import Modal from "../docs/Modal.jsx";
import { getWorkspace } from "../../core/workspace.js";
import { applyImport, downloadCalendar, previewImport, readCalendarFile } from "../../pages/calendar/calendarTransfer.js";
import "./calendar-dialogs.css";

const APPS = [
  ["Google Calendar", "https://calendar.google.com/calendar/u/0/r/settings/export", "In the tab that opened, choose the downloaded file, then Import."],
  ["Apple Calendar", "", "Open the downloaded file. Calendar asks which calendar to add it to."],
  ["Outlook", "https://outlook.live.com/calendar/0/addcalendar", "In the tab that opened, choose Upload from file and pick the download."],
  ["Another app", "", "Open the downloaded file with your calendar app, or use its Import option."],
];

/** Sync and import for the calendar, opened over the page so the calendar behind keeps its shape. */
export default function CalendarDialogs({ kind, projects, projectId, onClose, onDone }) {
  const [chosen, setChosen] = useState(projectId), [step, setStep] = useState(""), [review, setReview] = useState(null), [error, setError] = useState("");
  const project = projects.find((p) => p.id === chosen) ?? projects[0];
  if (!kind || !project) return null;

  const picker = <label>Project<select value={project.id} onChange={(e) => { setChosen(e.target.value); setReview(null); setStep(""); setError(""); }}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>;

  const send = ([name, url, next]) => {
    setError("");
    try {
      downloadCalendar(getWorkspace(), project.id);
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      setStep(`${name}: ${next}`);
    } catch (failure) { setError(failure.message); }
  };
  const read = async (file) => {
    if (!file) return;
    setReview(null); setError("");
    try {
      const parsed = await readCalendarFile(file);
      setReview({ ...parsed, file: file.name, counts: previewImport(getWorkspace(), project.id, parsed.events) });
    } catch (failure) { setError(failure.message); }
  };
  const confirm = () => {
    try {
      const c = applyImport(project.id, review.events);
      onDone(`Calendar imported: ${c.added} new, ${c.updated} updated, ${c.conflicts} protected.`);
      onClose();
    } catch (failure) { setError(failure.message); }
  };

  return (
    <Modal title={kind === "sync" ? "Add to your calendar" : "Import calendar"} onClose={onClose}>
      <section className="cal-dialog">
        {picker}
        {kind === "sync" ? <>
          <p>Which calendar do you use?</p>
          <div className="cal-apps">{APPS.map((app) => <button key={app[0]} type="button" className="button secondary" onClick={() => send(app)}>{app[0]}</button>)}</div>
          {step ? <p role="status" className="cal-step">{step}</p> : null}
          <p className="muted">This adds your dated work and sprints once, as they are now. Later changes are not sent to your calendar.</p>
        </> : <>
          <label className="cal-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void read(e.dataTransfer.files[0]); }}>
            <strong>{review ? review.file : "Choose a calendar file"}</strong><span>or drop an .ics file here</span>
            <input id="calendar-file" type="file" accept=".ics,text/calendar" onChange={(e) => void read(e.target.files?.[0])} />
          </label>
          {review ? <>
            <p role="status">{review.counts.added} new · {review.counts.updated} updates · {review.counts.unchanged} unchanged · {review.counts.conflicts} local edits protected</p>
            <div className="calendar-preview-list">{review.events.map((item) => <article key={item.uid}><strong>{item.title}</strong><small>{item.day}</small></article>)}{review.warnings.map((w) => <p key={w}>{w}</p>)}</div>
            <div className="modal-actions"><button type="button" className="button primary" id="calendar-import-confirm" disabled={!review.events.length} onClick={confirm}>Import</button></div>
          </> : null}
        </>}
        {error ? <p role="alert">{error}</p> : null}
      </section>
    </Modal>
  );
}
