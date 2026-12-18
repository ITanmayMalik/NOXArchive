import { Icon as Glyph } from "../../components/shell/ShellParts.jsx";
import { useState } from "react";
import { Link } from "react-router-dom";
import CalendarDialogs from "../../components/calendar/CalendarDialogs.jsx";
import { downloadCalendar } from "../calendar/calendarTransfer.js";
import { localTimezoneLabel } from "../calendar/calendarModel.js";
import { calendarAgenda, calendarDate, calendarDays, validCalendarDay } from "../../../../dist/features/project-calendar.js";
import { useProjectContext } from "./context.js";
import { Icon } from "../../components/project/legacy.jsx";

/** Legacy renderProjectCalendar(): month grid with a day agenda. */
export default function Calendar() {
  const { project, workspace, openTask, base, setSprintId } = useProjectContext();
  const [dialog, setDialog] = useState(""), [status, setStatus] = useState("");
  const today = calendarDate(new Date()), [sel, setSel] = useState({});
  const month = /^\d{4}-\d{2}$/.test(sel.month || "") && validCalendarDay(`${sel.month}-01`) ? sel.month : today.slice(0, 7);
  const day = validCalendarDay(sel.day) && sel.day.startsWith(month) ? sel.day : today.startsWith(month) ? today : `${month}-01`;
  const label = new Date(`${month}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" }), agenda = calendarAgenda(workspace, project.id, day);
  const undated = workspace.tasks.filter((t) => t.project === project.id && !validCalendarDay(t.due)).length;
  const choose = (d, focus) => { if (!validCalendarDay(d)) return; setSel({ month: d.slice(0, 7), day: d }); requestAnimationFrame(() => document.querySelector(focus)?.focus({ preventScroll: true })); };
  const step = (n) => { const d = new Date(`${month}-01T12:00:00`); d.setMonth(d.getMonth() + n); if (d.getFullYear() < 1900 || d.getFullYear() > 9999) return; choose(calendarDate(d), `[data-calendar-step="${n}"]`); };
  const onKey = (e) => {
    const b = e.target.closest("[data-calendar-day]"); if (!b || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return; e.preventDefault();
    const d = new Date(`${b.dataset.calendarDay}T12:00:00`), wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -wd, End: 6 - wd }[e.key]);
    if (d.getFullYear() < 1900 || d.getFullYear() > 9999) return; const next = calendarDate(d); choose(next, `[data-calendar-day="${next}"]`);
  };
  const exportFile = () => { try { downloadCalendar(workspace, project.id); setStatus("Calendar exported."); } catch (error) { setStatus(error.message); } };
  return (
    <section className="project-calendar" data-calendar-project={project.id} data-calendar-month={month}>
      <header className="calendar-toolbar"><div className="calendar-title"><span className="calendar-eyebrow">NOX ARCHIVE · PROJECT RHYTHM</span><h2>{label}</h2><p>Your work, with a little room to plan.</p></div>
        <div className="calendar-transfer"><button className="button secondary" onClick={() => setDialog("import")}><Icon name="download" /> Import</button><button className="button secondary" onClick={exportFile}><Icon name="share" /> Export</button><button className="button primary" onClick={() => setDialog("sync")}><Icon name="link" /> Add to calendar</button></div>
        <div className="calendar-controls"><button className="icon-button" data-calendar-step="-1" aria-label="Previous month" onClick={() => step(-1)}><Glyph name="chevron-left" /></button><label><span className="sr-only">Calendar month</span><input type="month" id="project-calendar-month" value={month} min="1900-01" max="9999-12" onChange={(e) => e.target.validity.valid && e.target.value && choose(`${e.target.value}-01`, "#project-calendar-month")} /></label><button className="icon-button" data-calendar-step="1" aria-label="Next month" onClick={() => step(1)}><Glyph name="chevron-right" /></button><button className="button secondary" data-calendar-today onClick={() => choose(today, "[data-calendar-today]")}>Today</button></div></header>
      {status ? <p role="status" className="calendar-status">{status}</p> : null}
      {dialog ? <CalendarDialogs key={dialog} kind={dialog} projects={[project]} projectId={project.id} onClose={() => setDialog("")} onDone={setStatus} /> : null}
      {(() => { const mCount = workspace.tasks.filter((t) => t.project === project.id && t.due?.startsWith(month)).length; return <div className="calendar-pulse"><span><strong>{mCount}</strong> {mCount === 1 ? "dated work item" : "dated work items"} this month</span><span><strong>{agenda.tasks.length}</strong> on your selected day</span><span><strong>{undated}</strong> unscheduled</span><span>Times in <strong>{localTimezoneLabel()}</strong></span></div>; })()}
      <div className="calendar-layout">
        <div className="calendar-month"><h3 id="calendar-month-title" className="sr-only">{label}</h3>
          <div className="calendar-weekdays" aria-hidden="true">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((n) => <span key={n}>{n}</span>)}</div>
          <div className="calendar-days" role="group" aria-labelledby="calendar-month-title" aria-describedby="calendar-keyboard-help" onKeyDown={onKey}>
            {calendarDays(month).map((date) => {
              const items = calendarAgenda(workspace, project.id, date), full = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "full" });
              return <button key={date} type="button" className={`calendar-day ${date.startsWith(month) ? "" : "calendar-outside"} ${date === today ? "calendar-current" : ""}`} data-calendar-day={date} aria-pressed={date === day} tabIndex={date === day ? 0 : -1} aria-label={`${full}${date === today ? ", today" : ""}, ${items.tasks.length} ${items.tasks.length === 1 ? "work item" : "work items"} due, ${items.sprints.length} ${items.sprints.length === 1 ? "sprint" : "sprints"}`} onClick={() => choose(date, `[data-calendar-day="${date}"]`)}>
                <span className="calendar-day-number">{Number(date.slice(-2))}</span>
                <span className="calendar-day-indicators">{items.tasks.length ? <span className="calendar-task-count">{items.tasks.length}<span className="sr-only"> {items.tasks.length === 1 ? "work item" : "work items"}</span></span> : null}{items.sprints.length ? <span className="calendar-sprint-dot" aria-hidden="true"></span> : null}</span>
                <span className="calendar-day-preview" aria-hidden="true">{items.tasks.slice(0, 2).map((t) => <span key={t.id} className={t.status === "Done" ? "is-complete" : ""}>{t.title}</span>)}</span></button>;
            })}
          </div>
          <p id="calendar-keyboard-help" className="sr-only">Use arrow keys to move between days. Home and End move to the start and end of the week.</p>
          <p className="calendar-legend"><span>Number: work items due</span><span>Dot: sprint scheduled</span></p></div>
        <aside className="calendar-agenda" aria-label="Selected day agenda"><header><span className="calendar-eyebrow">YOUR DAY</span><h3>{new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</h3><button className="button secondary" onClick={() => openTask(null, { due: day })}><Icon name="plus" /> Add work item</button></header>
          {agenda.tasks.map((t) => <button key={t.id} className="calendar-agenda-task" onClick={() => openTask(t)}><strong>{t.title}</strong><span>{t.key || ""} · {t.status} · {t.assignee || "Unassigned"}</span></button>)}
          {agenda.sprints.map((s) => <article key={s.id} className="calendar-sprint"><strong>{s.title}</strong><span>{s.start} to {s.end}</span><span>{s.status || "planned"}</span><Link to={`${base}/sprint`} onClick={() => setSprintId(s.id)}>Open sprint</Link></article>)}
          {!agenda.tasks.length && !agenda.sprints.length ? <p className="calendar-empty">Nothing scheduled for this day.</p> : null}
          <p className="calendar-undated">{undated} {undated === 1 ? "task has" : "tasks have"} no due date. Open a work item to schedule it.</p></aside>
      </div>
    </section>
  );
}
