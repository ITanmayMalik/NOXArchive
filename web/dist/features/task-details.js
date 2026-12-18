// Task details shared by the website and the Android app: priority, labels, comments and history, plus web extras.
// Field names and shapes match app/.../work/data/IssueDetails.kt.
export const PRIORITIES = ["Low", "Normal", "High", "Urgent"];
export const RULE_ACTIONS = { priority: "Set priority to", assign: "Assign to", label: "Add label" };
export const SCREENSHOT_LIMIT = 4;
const list = (value) => (Array.isArray(value) ? value : []);
const newId = () => crypto.randomUUID();

/** "a, b" or an array, as at most 12 unique labels of 40 characters. */
export function cleanLabels(value) {
  const seen = new Set();
  return (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map((label) => String(label).trim().replaceAll(",", "").slice(0, 40))
    .filter((label) => label && !seen.has(label.toLowerCase()) && seen.add(label.toLowerCase()))
    .slice(0, 12);
}
export const priorityOf = (task) => (PRIORITIES.includes(task?.priority) ? task.priority : "Normal");
/** Everyone on a task, the main assignee first. */
export const assigneesOf = (task) => [...new Set([task?.assignee, ...list(task?.coassignees)].filter((n) => n && n !== "Unassigned"))];

/** The detail fields a task form may set; fields the form left out stay as they are. */
export function detailFields(values) {
  const out = {};
  if (values.priority !== undefined) out.priority = PRIORITIES.includes(values.priority) ? values.priority : "Normal";
  if (values.labels !== undefined) out.labels = cleanLabels(values.labels);
  if (values.coassignees !== undefined) out.coassignees = [...new Set(list(values.coassignees).filter((n) => n && n !== "Unassigned" && n !== values.assignee))].slice(0, 12);
  if (values.screenshots !== undefined) out.screenshots = list(values.screenshots).filter((s) => /^data:image\/(webp|jpeg|png);base64,/.test(s?.src)).slice(0, SCREENSHOT_LIMIT);
  return out;
}

const find = (draft, taskId) => {
  const task = draft.tasks.find((t) => t.id === taskId);
  if (!task) throw Error("This work item no longer exists.");
  return task;
};
export function addComment(draft, taskId, author, message, now = Date.now()) {
  const body = String(message ?? "").trim();
  if (!body || body.length > 4000) throw Error("Write a comment of up to 4,000 characters.");
  const task = find(draft, taskId);
  task.issueComments = [...list(task.issueComments), { id: newId(), name: body, author, at: now }];
  record(draft, task, author, "commented on this issue", now);
}
/** "1h 30m", "45m", "2h" or a plain number of minutes; 0 when it is not a time. */
export function parseMinutes(text) {
  const value = String(text ?? "").trim().toLowerCase();
  if (/^\d+$/.test(value)) return Number(value);
  const match = /^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/.exec(value);
  return match && value ? Math.round(Number(match[1] || 0) * 60 + Number(match[2] || 0)) : 0;
}
export const formatMinutes = (minutes) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(" ") || "0m";
export const loggedMinutes = (task) => list(task?.timeLog).reduce((sum, entry) => sum + (entry.minutes || 0), 0);
export function logTime(draft, taskId, author, text, now = Date.now()) {
  const minutes = parseMinutes(text);
  if (!minutes || minutes > 60_000) throw Error("Enter a time such as 45m or 1h 30m.");
  const task = find(draft, taskId);
  task.timeLog = [...list(task.timeLog), { id: newId(), minutes, author, at: now }];
  record(draft, task, author, `logged ${formatMinutes(minutes)}`, now);
}
export function toggleWatch(draft, taskId, name) {
  const task = find(draft, taskId), watchers = list(task.watchers);
  task.watchers = watchers.includes(name) ? watchers.filter((n) => n !== name) : [...watchers, name];
}

/** Adds one line to the project's recent work feed (the newest 100 are kept). */
export function record(draft, task, actor, action, now = Date.now()) {
  const project = draft.projects.find((p) => p.id === task.project);
  if (!project) return;
  project.workActivity = [...list(project.workActivity), { id: newId(), name: action, issue: task.id, actor, at: now, status: task.status }].slice(-100);
}
export const activityFor = (project, taskId) => list(project?.workActivity).filter((a) => a.issue === taskId).sort((a, b) => b.at - a.at);

const statusKey = (task) => task.stage || task.status;
/** Runs the project's rules on work that just arrived in a status. */
export function applyRules(draft, before) {
  const old = new Map(before.map((t) => [t.id, t]));
  for (const task of draft.tasks) {
    const was = old.get(task.id);
    if (was && statusKey(was) === statusKey(task)) continue;
    for (const rule of list(draft.projects.find((p) => p.id === task.project)?.rules)) {
      if (rule.when !== statusKey(task)) continue;
      if (rule.action === "priority" && PRIORITIES.includes(rule.value)) task.priority = rule.value;
      else if (rule.action === "assign" && rule.value) task.assignee = rule.value;
      else if (rule.action === "label") task.labels = cleanLabels([...list(task.labels), rule.value]);
    }
  }
}
/** Writes what changed between two versions of the task list into each project's feed. */
export function recordChanges(draft, before, actor, statusName = (project, key) => key, now = Date.now()) {
  const old = new Map(before.map((t) => [t.id, t]));
  for (const task of draft.tasks) {
    const was = old.get(task.id);
    if (!was) { record(draft, task, actor, "created this issue", now); continue; }
    const changes = [];
    if (statusKey(was) !== statusKey(task)) changes.push(`moved this to ${statusName(draft.projects.find((p) => p.id === task.project), statusKey(task))}`);
    if (assigneesOf(was).join() !== assigneesOf(task).join()) changes.push(assigneesOf(task).length ? `assigned ${assigneesOf(task).join(", ")}` : "removed the assignee");
    if (priorityOf(was) !== priorityOf(task)) changes.push(`set priority to ${priorityOf(task)}`);
    if (list(was.labels).join() !== list(task.labels).join()) changes.push("changed the labels");
    if ((was.due || "") !== (task.due || "")) changes.push(task.due ? `set the due date to ${task.due}` : "cleared the due date");
    if (was.title !== task.title) changes.push("renamed this issue");
    if ((was.description || "") !== (task.description || "")) changes.push("edited the description");
    if (was.points !== task.points) changes.push(`set the estimate to ${task.points}`);
    if (list(was.screenshots).length < list(task.screenshots).length) changes.push("attached a screenshot");
    for (const action of changes) record(draft, task, actor, action, now);
  }
}

export const mentions = (text, name, allowEveryone = false) => {
  const s = String(text ?? "");
  if (!s.includes("@")) return false;
  if (allowEveryone && /(^|[\s([{"'“‘,:;])@everyone(?![\w])/i.test(s)) return true;
  if (!name) return false;
  return new RegExp(`(^|[\\s([{"'“‘,:;])@${String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "i").test(s);
};
/** Notices for one person: mentions of them (including doc comments), and other people's changes to work they watch. */
export function taskNotices(state, me, since = 0, { allowEveryone = false, includeNotes = true } = {}) {
  if (!me) return [];
  const out = [];
  for (const task of list(state.tasks)) {
    const href = `/project/${task.project}/board`, about = `${task.key || ""} ${task.title}`.trim();
    for (const c of list(task.issueComments))
      if (c.author !== me && c.at > since && mentions(c.name, me, allowEveryone)) out.push({ id: `mention:${c.id}`, kind: "mention", title: `${c.author} mentioned you`, body: `${about}: ${c.name}`, href, at: c.at, actor: c.author });
    if (!list(task.watchers).includes(me)) continue;
    for (const a of activityFor(list(state.projects).find((p) => p.id === task.project), task.id))
      if (a.actor !== me && a.at > since) out.push({ id: `watch:${a.id}`, kind: "task", title: `${a.actor} ${a.name}`, body: about, href, at: a.at, actor: a.actor });
  }
  if (includeNotes) {
    for (const note of list(state.notes)) {
      const href = `/docs?${note.kind === "sheet" ? "sheet" : "note"}=${encodeURIComponent(note.id)}`;
      const title = note.title || "Untitled document";
      for (const c of list(note.comments)) {
        if (c.author !== me && (c.createdAt || 0) > since && mentions(c.body || c.name, me, allowEveryone)) {
          out.push({ id: `mention:note:${c.id}`, kind: "mention", title: `${c.author} mentioned you in ${title}`, body: c.body || c.name || "", href, at: c.createdAt || Date.now(), actor: c.author });
        }
        for (const r of list(c.replies)) {
          if (r.author !== me && (r.createdAt || 0) > since && mentions(r.body || r.name, me, allowEveryone)) {
            out.push({ id: `mention:reply:${r.id}`, kind: "mention", title: `${r.author} mentioned you in ${title}`, body: r.body || r.name || "", href, at: r.createdAt || Date.now(), actor: r.author });
          }
        }
      }
    }
  }
  return out;
}
