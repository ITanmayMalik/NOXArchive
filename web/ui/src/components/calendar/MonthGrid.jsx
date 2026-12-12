import { useEffect, useId, useMemo, useRef } from "react";
import { calendarDays, fullDate, groupByDay, monthLabel, monthOf, navigateDay } from "../../pages/calendar/calendarModel.js";
import "./calendar.css";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PREVIEWS = 2;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Legacy month grid (calendar-month/calendar-days/calendar-day markup) with keyboard navigation. */
export default function MonthGrid({ headingId, selected, today, schedule, onSelect, onOpen }) {
  const month = monthOf(selected);
  const days = useMemo(() => calendarDays(month), [month]);
  const byDay = useMemo(() => groupByDay(days, schedule), [days, schedule]);
  const gridRef = useRef(null);
  const moveFocus = useRef(false);
  const helpId = useId();

  // After an arrow key, focus follows the selected day even when it lands in another month.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector(`[data-calendar-day="${selected}"]`)?.focus({ preventScroll: true });
  }, [selected]);

  function onKeyDown(event) {
    const cell = event.target.closest?.("[data-calendar-day]");
    if (!cell || event.altKey || event.ctrlKey || event.metaKey) return;
    const day = cell.dataset.calendarDay;
    if (event.key === "Enter") {
      event.preventDefault();
      onSelect(day);
      onOpen?.();
      return;
    }
    const next = navigateDay(day, event.key);
    if (!next) return;
    event.preventDefault();
    if (next === day) return;
    moveFocus.current = true;
    onSelect(next);
  }

  return (
    <div className="calendar-month">
      <h3 id={headingId} className="sr-only">{monthLabel(selected)}</h3>
      <div className="calendar-weekdays" aria-hidden="true">
        {WEEK.map((name) => <span key={name}>{name}</span>)}
      </div>
      <div ref={gridRef} className="calendar-days" role="group" aria-labelledby={headingId} aria-describedby={helpId} onKeyDown={onKeyDown}>
        {days.map((day) => (
          <DayCell
            key={day}
            day={day}
            inMonth={monthOf(day) === month}
            isToday={day === today}
            isSelected={day === selected}
            items={byDay.get(day)}
            onPick={onSelect}
          />
        ))}
      </div>
      <p id={helpId} className="sr-only">
        Use arrow keys to move between days. Home and End move to the start and end of the week. Page Up and Page Down change month. Enter opens the selected day.
      </p>
      <p className="calendar-legend">
        <span>Number: work items due</span>
        <span>Dot: sprint scheduled</span>
      </p>
    </div>
  );
}

function DayCell({ day, inMonth, isToday, isSelected, items, onPick }) {
  const tasks = items?.tasks ?? [];
  const sprints = items?.sprints ?? [];
  const previews = tasks.slice(0, PREVIEWS).map((task) => ({ key: `t-${task.id}`, label: task.title, done: task.status === "Done" }));
  const more = tasks.length - previews.length;
  const label = [fullDate(day) + (isToday ? ", today" : ""), `${tasks.length} work items due`, `${sprints.length} sprints`].join(", ");
  const extra = !inMonth ? "calendar-outside" : "";
  return (
    <button
      type="button"
      className={`calendar-day ${extra} ${isToday ? "calendar-current" : ""}`.trim()}
      data-calendar-day={day}
      aria-pressed={isSelected}
      tabIndex={isSelected ? 0 : -1}
      aria-label={label}
      onClick={() => onPick(day)}
    >
      <span className="calendar-day-number">{Number(day.slice(-2))}</span>
      <span className="calendar-day-indicators">
        {tasks.length > 0 && (
          <span className="calendar-task-count">{tasks.length}<span className="sr-only"> work items</span></span>
        )}
        {sprints.length > 0 && <span className="calendar-sprint-dot" aria-hidden="true" />}
      </span>
      <span className="calendar-day-preview" aria-hidden="true">
        {previews.map((item) => (
          <span key={item.key} className={item.done ? "is-complete" : ""}>{item.label}</span>
        ))}
        {more > 0 && <span className="calendar-day-more">+{more} more</span>}
      </span>
    </button>
  );
}
