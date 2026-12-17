import { Icon as Glyph } from "../shell/ShellParts.jsx";
import { icon } from "../../../../dist/icons.js";
import { svgElement } from "../project/svg.jsx";

/** Legacy calendar header: title, import/export, and month controls (same markup as renderProjectCalendar). */
export default function CalendarToolbar({ headingId, label, month, onPrev, onNext, onToday, onMonth, onImport, onExport, onSync }) {
  return (
    <header className="calendar-toolbar">
      <div className="calendar-title">
        <span className="calendar-eyebrow">NOX ARCHIVE · PROJECT RHYTHM</span>
        <h2 id={headingId}>{label}</h2>
        <p>Your work, with a little room to plan.</p>
      </div>
      <div className="calendar-transfer">
        <button type="button" className="button secondary" data-calendar-transfer="import" onClick={onImport}>
          {svgElement(icon("download"))} Import
        </button>
        <button type="button" className="button secondary" data-calendar-transfer="export" onClick={onExport}>
          {svgElement(icon("share"))} Export
        </button>
        <button type="button" className="button primary" data-calendar-transfer="subscribe" onClick={onSync}>
          {svgElement(icon("link"))} Add to calendar
        </button>
      </div>
      <div className="calendar-controls">
        <button type="button" className="icon-button" data-calendar-step="-1" aria-label="Previous month" onClick={onPrev}><Glyph name="chevron-left" /></button>
        <label>
          <span className="sr-only">Calendar month</span>
          <input type="month" id="project-calendar-month" value={month} min="1900-01" max="9999-12" onChange={(event) => event.target.validity.valid && onMonth(event.target.value)} />
        </label>
        <button type="button" className="icon-button" data-calendar-step="1" aria-label="Next month" onClick={onNext}><Glyph name="chevron-right" /></button>
        <button type="button" className="button secondary" data-calendar-today onClick={onToday}>Today</button>
      </div>
    </header>
  );
}
