import { useCallback, useId, useRef, useState } from "react";
import { getWorkspace, useWorkspace } from "../core/workspace.js";
import CalendarToolbar from "../components/calendar/CalendarToolbar.jsx";
import MonthGrid from "../components/calendar/MonthGrid.jsx";
import DayPanel from "../components/calendar/DayPanel.jsx";
import ImportReview from "../components/calendar/ImportReview.jsx";
import { calendarDate, dayItems, monthLabel, monthOf, projectSchedule, shiftMonth, validCalendarDay } from "./calendar/calendarModel.js";
import { applyImport, downloadCalendar, previewImport, readCalendarFile } from "./calendar/calendarTransfer.js";

/** Project calendar with the legacy project markup; the month grid is the only redesigned part. */
export default function Calendar() {
  const state = useWorkspace();
  const [chosenId, setChosenId] = useState("");
  const [selected, setSelected] = useState(() => calendarDate(new Date()));
  const [status, setStatus] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [review, setReview] = useState(null);
  const [importError, setImportError] = useState("");
  const panelHeading = useRef(null);
  const titleId = useId();
  const gridTitleId = useId();
  const panelId = useId();

  const projects = state.projects;
  const project = projects.find((item) => item.id === chosenId) ?? projects[0];
  const today = calendarDate(new Date());
  const closeImport = useCallback(() => { setImportOpen(false); setReview(null); setImportError(""); }, []);

  if (!project) {
    return (
      <div className="calendar-page">
        <p className="calendar-empty">Create a project to start scheduling work on the calendar.</p>
      </div>
    );
  }

  const month = monthOf(selected);
  const schedule = projectSchedule(state, project.id);
  const items = dayItems(schedule, selected);
  const monthCount = schedule.tasks.filter((task) => task.due.startsWith(month)).length;

  function chooseProject(id) {
    setChosenId(id);
    setStatus("");
  }

  function chooseMonth(value) {
    const day = `${value}-01`;
    if (validCalendarDay(day)) setSelected(day);
  }

  function onFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setReview(null);
    setImportError("");
    readCalendarFile(file)
      .then((parsed) => setReview({ ...parsed, counts: previewImport(getWorkspace(), project.id, parsed.events), projectId: project.id }))
      .catch((error) => setImportError(error.message));
  }

  function confirmImport() {
    try {
      const counts = applyImport(review.projectId, review.events);
      closeImport();
      setStatus(`Calendar imported: ${counts.added} new, ${counts.updated} updated, ${counts.conflicts} protected.`);
    } catch (error) {
      setImportError(error.message);
    }
  }

  function exportCalendarFile() {
    try {
      downloadCalendar(getWorkspace(), project.id);
      setStatus("Calendar exported. Import the file for a snapshot, or use Calendar sync for ongoing updates.");
    } catch (error) {
      setStatus(error.message);
    }
  }

  return (
    <div className="calendar-page">
      <label className="calendar-project-picker">
        Project
        <select value={project.id} onChange={(event) => chooseProject(event.target.value)}>
          {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>

      <section className="project-calendar" data-calendar-project={project.id} data-calendar-month={month} aria-labelledby={titleId}>
        <CalendarToolbar
          headingId={titleId}
          label={monthLabel(selected)}
          month={month}
          onPrev={() => setSelected((day) => shiftMonth(day, -1))}
          onNext={() => setSelected((day) => shiftMonth(day, 1))}
          onToday={() => setSelected(today)}
          onMonth={chooseMonth}
          onImport={() => setImportOpen(true)}
          onExport={exportCalendarFile}
        />

        <div className="calendar-pulse">
          <span><strong>{monthCount}</strong> dated work items this month</span>
          <span><strong>{items.tasks.length}</strong> on your selected day</span>
          <span><strong>{schedule.undated}</strong> unscheduled</span>
        </div>

        {status && <p role="status" className="calendar-status">{status}</p>}

        <div className="calendar-layout">
          <MonthGrid
            headingId={gridTitleId}
            selected={selected}
            today={today}
            schedule={schedule}
            onSelect={setSelected}
            onOpen={() => panelHeading.current?.focus()}
          />
          <DayPanel
            headingId={panelId}
            headingRef={panelHeading}
            day={selected}
            projectId={project.id}
            items={items}
            undated={schedule.undated}
          />
        </div>
      </section>

      <ImportReview
        open={importOpen}
        review={review}
        error={importError}
        onFile={onFile}
        onConfirm={confirmImport}
        onClose={closeImport}
      />
    </div>
  );
}
