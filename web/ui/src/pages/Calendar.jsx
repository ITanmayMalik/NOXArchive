import { useId, useRef, useState } from "react";
import { getWorkspace, useWorkspace } from "../core/workspace.js";
import CalendarToolbar from "../components/calendar/CalendarToolbar.jsx";
import MonthGrid from "../components/calendar/MonthGrid.jsx";
import DayPanel from "../components/calendar/DayPanel.jsx";
import CalendarDialogs from "../components/calendar/CalendarDialogs.jsx";
import { calendarDate, dayItems, localTimezoneLabel, monthLabel, monthOf, projectSchedule, shiftMonth, validCalendarDay } from "./calendar/calendarModel.js";
import { downloadCalendar } from "./calendar/calendarTransfer.js";

/** Project calendar with the legacy project markup; the month grid is the only redesigned part. */
export default function Calendar() {
  const state = useWorkspace();
  const [chosenId, setChosenId] = useState("");
  const [selected, setSelected] = useState(() => calendarDate(new Date()));
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState("");
  const panelHeading = useRef(null);
  const titleId = useId();
  const gridTitleId = useId();
  const panelId = useId();

  const projects = state.projects;
  const project = projects.find((item) => item.id === chosenId) ?? projects[0];
  const today = calendarDate(new Date());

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

  function exportCalendarFile() {
    try {
      downloadCalendar(getWorkspace(), project.id);
      setStatus("Calendar exported. Import the file into any calendar app.");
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
          onImport={() => setDialog("import")}
          onSync={() => setDialog("sync")}
          onExport={exportCalendarFile}
        />

        <div className="calendar-pulse">
          <span><strong>{monthCount}</strong> {monthCount === 1 ? "dated work item" : "dated work items"} this month</span>
          <span><strong>{items.tasks.length}</strong> on your selected day</span>
          <span><strong>{schedule.undated}</strong> unscheduled</span>
          <span>Times in <strong>{localTimezoneLabel()}</strong></span>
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

      {dialog ? <CalendarDialogs key={dialog} kind={dialog} projects={projects} projectId={project.id} onClose={() => setDialog("")} onDone={setStatus} /> : null}
    </div>
  );
}
