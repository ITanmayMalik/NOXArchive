/** Legacy agenda (calendar-agenda markup) for the selected day. */
export default function DayPanel({ headingId, headingRef, day, projectId, items, undated }) {
  const { tasks, sprints } = items;
  const heading = new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  return (
    <aside className="calendar-agenda" aria-label="Selected day agenda">
      <header>
        <span className="calendar-eyebrow">YOUR DAY</span>
        <h3 id={headingId} ref={headingRef} tabIndex={-1}>{heading}</h3>
      </header>
      {tasks.map((task) => (
        <button type="button" key={task.id} className="calendar-agenda-task" data-action="edit-task" data-id={task.id}>
          <strong>{task.title}</strong>
          <span>{[task.key, task.status, task.assignee || "Unassigned"].filter(Boolean).join(" · ")}</span>
        </button>
      ))}
      {sprints.map((sprint) => (
        <article key={sprint.id} className="calendar-sprint">
          <strong>{sprint.title}</strong>
          <span>{sprint.start} to {sprint.end}</span>
          <span>{sprint.status || "planned"}</span>
          <a href={`/project/${encodeURIComponent(projectId)}/sprint`} data-action="view-sprint" data-id={sprint.id} data-project={projectId}>Open sprint</a>
        </article>
      ))}
      {!tasks.length && !sprints.length && <p className="calendar-empty">Nothing scheduled for this day.</p>}
      <p className="calendar-undated">
        {undated} {undated === 1 ? "task has" : "tasks have"} no due date. Open a work item to schedule it.
      </p>
    </aside>
  );
}
