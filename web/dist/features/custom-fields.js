// Per-project custom fields. Definitions live on the project (`customFields`), values on each
// work item (`fields`, keyed by field id so a name never has to match).

export const FIELD_TYPES = { text: "Text", number: "Number", date: "Date", checkbox: "Checkbox", select: "Single select" };
export const FIELD_LIMIT = 15;
export const OPTION_LIMIT = 20;
const TEXT_LIMIT = 200;
// Names the CSV import already reads as built-in columns.
const RESERVED = new Set("summary title task taskname name status workflowstatus storypoints storypointestimate customfieldstorypoints customfieldstorypointestimate points estimate assignee assignedto assigneeemail description type key".split(" "));

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "") || name.toLowerCase();

export const projectFields = (project) => (Array.isArray(project?.customFields) ? project.customFields : []);

const project = (draft, projectId) => {
  const found = draft.projects.find((item) => item.id === projectId);
  if (!found) throw Error("This project no longer exists.");
  return found;
};

/** @param {object} draft Workspace draft. @param {string} projectId Owner project. @param {{name: string, type: string, options?: string}} values Options are comma separated. */
export function addField(draft, projectId, { name, type, options = "" }) {
  const target = project(draft, projectId), fields = projectFields(target);
  const clean = String(name || "").trim().replace(/\s+/g, " ");
  if (!clean || clean.length > 40) throw Error("Field names must contain 1 to 40 characters.");
  if (!Object.hasOwn(FIELD_TYPES, type)) throw Error("Choose a field type.");
  // names become CSV header cells, so none may start like a spreadsheet formula
  if (/^[=+@\-]/.test(clean)) throw Error("Field names cannot start with =, +, - or @.");
  if (RESERVED.has(slug(clean))) throw Error(`“${clean}” is already a built-in column. Choose another name.`);
  if (fields.some((field) => slug(field.name) === slug(clean))) throw Error("This project already has a field with that name.");
  if (fields.length >= FIELD_LIMIT) throw Error(`A project can have up to ${FIELD_LIMIT} custom fields.`);
  const field = { id: crypto.randomUUID(), name: clean, type };
  if (type === "select") {
    const list = [...new Set(String(options).split(",").map((option) => option.trim()).filter(Boolean))];
    if (!list.length || list.length > OPTION_LIMIT || list.some((option) => option.length > 40)) throw Error(`Enter 1 to ${OPTION_LIMIT} options of up to 40 characters, separated by commas.`);
    field.options = list;
  }
  target.customFields = [...fields, field];
  return field;
}

/** Removes a field and every value stored for it. */
export function removeField(draft, projectId, fieldId) {
  const target = project(draft, projectId);
  target.customFields = projectFields(target).filter((field) => field.id !== fieldId);
  for (const task of draft.tasks) {
    if (task.project !== projectId || !task.fields || !(fieldId in task.fields)) continue;
    // a new object (never a deleted key on the task itself), so sync carries the removal
    const { [fieldId]: _, ...rest } = task.fields;
    task.fields = rest;
  }
}

/** Reads one raw form or CSV value. @returns {string|number|boolean|undefined} undefined when empty. */
function cleanValue(field, raw) {
  if (field.type === "checkbox") {
    if (typeof raw === "boolean") return raw || undefined;
    const word = String(raw ?? "").trim().toLowerCase();
    if (["", "no", "false", "0"].includes(word)) return undefined;
    if (["yes", "true", "1"].includes(word)) return true;
    throw Error(`${field.name} must be Yes or No.`);
  }
  const text = String(raw ?? "").trim();
  if (!text) return undefined;
  if (field.type === "number") {
    const value = Number(text);
    if (!Number.isFinite(value)) throw Error(`${field.name} must be a number.`);
    return value;
  }
  if (field.type === "date") {
    const time = Date.parse(`${text}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) throw Error(`${field.name} must be a date written as YYYY-MM-DD.`);
    return text;
  }
  if (field.type === "select") {
    const option = field.options.find((item) => item.toLowerCase() === text.toLowerCase());
    if (!option) throw Error(`${field.name} must be one of: ${field.options.join(", ")}.`);
    return option;
  }
  if (text.length > TEXT_LIMIT) throw Error(`${field.name} can be up to ${TEXT_LIMIT} characters.`);
  return text;
}

/** Keeps only this project's fields, validated. @returns {object} Values keyed by field id. */
export function cleanValues(fields, raw) {
  const values = {};
  for (const field of fields) {
    const value = cleanValue(field, raw?.[field.id]);
    if (value !== undefined) values[field.id] = value;
  }
  return values;
}

export function formatValue(field, value) {
  if (field.type === "checkbox") return value ? "Yes" : "";
  return value === undefined || value === null ? "" : String(value);
}

/** Items matching one field. An empty wanted value matches everything. */
export function filterByField(tasks, field, wanted) {
  if (!field || wanted === "" || wanted === undefined) return tasks;
  return tasks.filter((task) => {
    const value = task.fields?.[field.id];
    if (field.type === "checkbox") return (value === true) === (wanted === "yes");
    if (field.type === "text") return String(value ?? "").toLowerCase().includes(String(wanted).trim().toLowerCase());
    if (field.type === "number") return value !== undefined && value === Number(wanted);
    return value === wanted;
  });
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Sorted copy by one field. Items without a value stay last in both directions. */
export function sortByField(tasks, field, direction) {
  const sign = direction === "desc" ? -1 : 1;
  const read = (task) => {
    const value = task.fields?.[field.id];
    if (field.type === "checkbox") return value ? 1 : 0;
    if (field.type === "select") return value === undefined ? undefined : field.options.indexOf(value);
    return value;
  };
  return [...tasks].sort((a, b) => {
    const left = read(a), right = read(b);
    if (left === undefined || right === undefined) return (left === undefined ? 1 : 0) - (right === undefined ? 1 : 0);
    return sign * (typeof left === "number" ? left - right : collator.compare(left, right));
  });
}
