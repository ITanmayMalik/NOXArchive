import { useEffect, useRef, useState } from "react";
import "./timeline.css";
import { useProjectContext } from "./context.js";
import { setDates } from "./actions.js";
import { isClosedSprintTask } from "../../../../dist/features/project-management.js";
import { statusOf } from "../../../../dist/features/workflow.js";
import { blockers } from "../../../../dist/features/task-dependencies.js";
import { ZOOMS, timelineRows, chartRange, ticks, shiftDates, span, toDay } from "../../../../dist/features/timeline.js";

const ROW = 44;
const HEAD = 32;
const nice = (day) => new Date(day * 86_400_000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const range_ = (s) => (s.from === s.to ? nice(s.from) : `${nice(s.from)} to ${nice(s.to)}`);
const today_ = () => { const d = new Date(); return toDay(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`); };

function usePhone() {
  const [phone, setPhone] = useState(() => matchMedia("(max-width:760px)").matches);
  useEffect(() => { const m = matchMedia("(max-width:760px)"), f = () => setPhone(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return phone;
}

export default function Timeline() {
  const { project, workspace, announce, openTask } = useProjectContext();
  const [zoom, setZoom] = useState("week"), [drag, setDrag] = useState(null), [spoken, setSpoken] = useState("");
  const phone = usePhone(), scroller = useRef(null), moved = useRef(false);
  const tasks = workspace.tasks.filter((t) => t.project === project.id);
  const preview = (t) => (drag?.id === t.id ? { ...t, ...shiftDates(t, drag.mode, drag.days) } : t);
  const { rows, undated } = timelineRows(project.epics, tasks);
  const sprints = (workspace.sprints || []).filter((s) => s.project === project.id && toDay(s.start) !== null && toDay(s.end) !== null);
  const today = today_();
  const range = chartRange([...rows.map((r) => r.span), ...sprints.map((s) => ({ from: toDay(s.start), to: toDay(s.end) }))], today, zoom === "month" ? 365 : zoom === "week" ? 84 : 42);
  const px = ZOOMS[zoom], width = range.days * px, x = (day) => (day - range.from) * px;

  // open with today in view
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = Math.max(0, x(today) - 3 * px - 40); }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const editable = (task) => !phone && !isClosedSprintTask(workspace, task);
  const commit = (task, mode, days) => {
    const next = shiftDates(task, mode, days);
    if (!next || !days) return;
    const result = setDates(task.id, next);
    announce(result);
    if (result.ok) setSpoken(`${task.key}: ${range_(span(next))}`);
  };
  const down = (e, task, mode) => {
    if (!editable(task) || e.button !== 0) return;
    e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); moved.current = false;
    setDrag({ id: task.id, mode, x: e.clientX, days: 0 });
  };
  const move = (e) => {
    if (!drag) return;
    const days = Math.round((e.clientX - drag.x) / px);
    if (Math.abs(e.clientX - drag.x) > 4) moved.current = true;
    if (days !== drag.days) setDrag({ ...drag, days });
  };
  const up = (task) => { if (!drag) return; setDrag(null); commit(task, drag.mode, drag.days); };
  const keys = (e, task) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step || e.altKey || e.metaKey || !editable(task)) return;
    e.preventDefault();
    commit(task, e.shiftKey ? "end" : e.ctrlKey ? "start" : "move", step);
  };

  // bar positions, for the dependency arrows
  const at = new Map();
  rows.forEach((row, index) => {
    if (row.kind !== "task") return;
    const s = span(preview(row.task));
    at.set(row.id, { left: x(s.from), right: x(s.to + 1), y: HEAD + index * ROW + ROW / 2 });
  });
  const arrows = rows.flatMap((row) => (row.kind !== "task" ? [] : blockers(workspace, row.task).filter((b) => at.has(b.id)).map((b) => {
    const a = at.get(b.id), z = at.get(row.id);
    return { id: `${b.id}>${row.id}`, label: `${b.key} blocks ${row.task.key}`, d: `M${a.right} ${a.y} h8 V${z.y - (z.y > a.y ? ROW / 2 : -ROW / 2)} H${z.left - 10} V${z.y} H${z.left - 2}` };
  })));

  return (
    <div className="timeline">
      <div className="timeline-tools">
        <div role="group" aria-label="Zoom">{Object.keys(ZOOMS).map((k) => <button key={k} type="button" className="button secondary" aria-pressed={zoom === k} onClick={() => setZoom(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div>
        <p className="muted" id="timeline-help">{phone ? "Tap an item to open it. Scroll sideways to see other dates." : "Drag a bar to move it, or its ends to resize. With a bar focused: arrows move, Shift+arrows change the due date, Ctrl+arrows the start date."}</p>
      </div>
      <p role="status" className="sr-only">{spoken}</p>
      <div className="timeline-body">
        {!rows.length ? <div className="empty-state"><h2>Nothing scheduled yet</h2><p>Give a work item a start or due date and it appears here.</p></div> : (
          <div className="timeline-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Timeline chart">
            <div className="timeline-grid" style={{ "--chart": `${width}px`, "--row": `${ROW}px` }}>
              <div className="timeline-labels">
                <div className="timeline-head" style={{ height: HEAD }}>Work item</div>
                {rows.map((row) => row.kind === "epic"
                  ? <div key={row.id} className="timeline-label timeline-epic-label"><strong>{row.epic.name}</strong></div>
                  : <button key={row.id} type="button" className="timeline-label" onClick={() => openTask(row.task)} title={row.task.title}><small>{row.task.key}</small><span>{row.task.title}</span></button>)}
              </div>
              <div className="timeline-chart" style={{ width }}>
                {sprints.map((s) => <div key={s.id} className="timeline-sprint" style={{ left: x(toDay(s.start)), width: (toDay(s.end) - toDay(s.start) + 1) * px }} title={`${s.title}: ${range_({ from: toDay(s.start), to: toDay(s.end) })}`}><span>{s.title}</span></div>)}
                {today >= range.from && today < range.from + range.days && <div className="timeline-today" style={{ left: x(today) + px / 2 }} title="Today" />}
                <div className="timeline-head timeline-axis" style={{ height: HEAD }}>{ticks(range, zoom).map((t) => <span key={t.day} style={{ left: x(t.day) }}>{t.text}</span>)}</div>
                {rows.map((row) => {
                  if (row.kind === "epic") {
                    const s = row.span;
                    return <div key={row.id} className="timeline-row"><div className="timeline-epic" style={{ left: x(s.from), width: (s.to - s.from + 1) * px }} role="img" aria-label={`Epic ${row.epic.name}, ${range_(s)}`} title={`${row.epic.name}: ${range_(s)}`} /></div>;
                  }
                  const task = preview(row.task), s = span(task), can = editable(row.task), status = statusOf(project, row.task);
                  const describe = `${row.task.key} ${row.task.title}, ${range_(s)}, ${status.name}`;
                  return (
                    <div key={row.id} className="timeline-row">
                      <button type="button" className={`timeline-bar status-${status.color}${can ? " can-drag" : ""}`} style={{ left: x(s.from), width: (s.to - s.from + 1) * px }} aria-label={describe} aria-describedby="timeline-help" title={describe}
                        onPointerDown={(e) => down(e, row.task, "move")} onPointerMove={move} onPointerUp={() => up(row.task)} onPointerCancel={() => setDrag(null)}
                        onKeyDown={(e) => keys(e, row.task)} onClick={() => { if (!moved.current) openTask(row.task); moved.current = false; }}>
                        {can && <span className="timeline-grip start" aria-hidden="true" onPointerDown={(e) => down(e, row.task, "start")} />}
                        {can && <span className="timeline-grip end" aria-hidden="true" onPointerDown={(e) => down(e, row.task, "end")} />}
                      </button>
                    </div>
                  );
                })}
                <svg className="timeline-arrows" width={width} height={HEAD + rows.length * ROW} aria-hidden="true">
                  <defs><marker id="timeline-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" /></marker></defs>
                  {arrows.map((a) => <path key={a.id} d={a.d} markerEnd="url(#timeline-arrow)"><title>{a.label}</title></path>)}
                </svg>
              </div>
            </div>
          </div>
        )}
        <aside className="timeline-undated" aria-label="Items without dates">
          <h2>No dates yet <span className="muted">{undated.length}</span></h2>
          {!undated.length && <p className="muted">Every work item is on the timeline.</p>}
          <ul>{undated.map((t) => <li key={t.id}><button type="button" onClick={() => openTask(t)}><small>{t.key}</small><span>{t.title}</span></button></li>)}</ul>
        </aside>
      </div>
      {!!arrows.length && <p className="sr-only">Dependencies: {arrows.map((a) => a.label).join(", ")}.</p>}
    </div>
  );
}
