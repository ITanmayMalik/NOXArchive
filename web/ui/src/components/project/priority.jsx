import "./priority.css";

// Arrows say how soon: two up (urgent), one up (high), equals (normal), one down (low).
const SHAPES = { Urgent: "M5 11l7-6 7 6M5 19l7-6 7 6", High: "M5 15l7-7 7 7", Normal: "M5 9h14M5 15h14", Low: "M5 9l7 7 7-7" };

export function PriorityIcon({ priority = "Normal", label = true }) {
  const name = SHAPES[priority] ? priority : "Normal";
  return <svg className="prio-icon" data-priority={name} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role={label ? "img" : undefined} aria-label={label ? `${name} priority` : undefined} aria-hidden={label ? undefined : "true"}><path d={SHAPES[name]} /></svg>;
}

/** One tap to pick, lowest on the left. */
export function PriorityPicker({ value, options, onChange }) {
  return <fieldset className="prio-picker"><legend>Priority</legend>
    {options.map((p) => <label key={p}><input type="radio" name="priority" value={p} checked={value === p} onChange={() => onChange(p)} /><PriorityIcon priority={p} label={false} />{p}</label>)}
  </fieldset>;
}
