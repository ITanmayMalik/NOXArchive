/** Backlog filter and sort by one custom field. */
export function FieldBar({ fields, filter, onFilter, sort, onSort }) {
  const field = fields.find((f) => f.id === filter.id);
  const set = (value) => onFilter({ ...filter, value });
  const choices = field?.type === "select" ? field.options.map((o) => [o, o]) : field?.type === "checkbox" ? [["yes", "Yes"], ["no", "No"]] : null;
  const sorted = sort.column?.startsWith("field:") ? `${sort.column.slice(6)}|${sort.direction}` : "";
  return (
    <div className="field-bar">
      <label>Filter by<select value={field ? filter.id : ""} onChange={(e) => onFilter({ id: e.target.value, value: "" })}><option value="">No field</option>{fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      {field ? <label>{field.name} is{choices
        ? <select value={filter.value} onChange={(e) => set(e.target.value)}><option value="">Any</option>{choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        : <input type={field.type === "text" ? "search" : field.type} step={field.type === "number" ? "any" : undefined} value={filter.value} onChange={(e) => set(e.target.value)} />}</label> : null}
      <label>Sort by field<select value={sorted} onChange={(e) => { const [id, direction] = e.target.value.split("|"); onSort(id ? { column: `field:${id}`, direction } : {}); }}>
        <option value="">Off</option>{fields.flatMap((f) => [["asc", "ascending"], ["desc", "descending"]].map(([d, l]) => <option key={f.id + d} value={`${f.id}|${d}`}>{f.name}, {l}</option>))}</select></label>
    </div>
  );
}
