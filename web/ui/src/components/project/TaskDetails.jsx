import { useState } from "react";
import { PRIORITIES, RULE_ACTIONS, SCREENSHOT_LIMIT, activityFor, assigneesOf, cleanLabels, formatMinutes, loggedMinutes, mentions } from "../../../../dist/features/task-details.js";
import { projectAssignees } from "../../../../dist/store.js";
import { compressImage, IMAGE_ACCEPT } from "../../pages/docs/image-compress.js";
import { addTime, commentOn, me, saveTemplate, watch } from "../../pages/project/actions.js";
import "./task-details.css";

const when = (at) => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Priority, labels, extra assignees and screenshots: saved with the rest of the form. */
export function DetailFields({ workspace, projectId, value, onChange }) {
  const [error, setError] = useState("");
  const set = (patch) => onChange({ ...value, ...patch });
  const others = projectAssignees(workspace, projectId).filter((n) => n !== "Unassigned" && n !== value.assignee);
  async function attach(files) {
    setError("");
    try {
      const added = [];
      for (const file of [...files].slice(0, SCREENSHOT_LIMIT - value.screenshots.length)) added.push({ id: crypto.randomUUID(), name: file.name.slice(0, 120), src: await compressImage(file, 150_000) });
      set({ screenshots: [...value.screenshots, ...added] });
    } catch (e) { setError(e.message || "That image could not be added."); }
  }
  return (
    <>
      <div className="form-two">
        <label>Priority<select name="priority" value={value.priority} onChange={(e) => set({ priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>Labels<input name="labels" value={value.labels} onChange={(e) => set({ labels: e.target.value })} placeholder="design, bug fix" /></label>
      </div>
      {others.length ? <fieldset className="td-people"><legend>Also assigned <span className="muted">(optional)</span></legend>
        {others.map((n) => <label key={n}><input type="checkbox" checked={value.coassignees.includes(n)} onChange={(e) => set({ coassignees: e.target.checked ? [...value.coassignees, n] : value.coassignees.filter((x) => x !== n) })} />{n}</label>)}
      </fieldset> : null}
      <div className="td-shots"><span>Screenshots</span>
        {value.screenshots.map((s) => <figure key={s.id}><a href={s.src} download={s.name} title={`Download ${s.name}`}><img src={s.src} alt={s.name} /></a><button type="button" aria-label={`Remove ${s.name}`} onClick={() => set({ screenshots: value.screenshots.filter((x) => x.id !== s.id) })}>×</button></figure>)}
        {value.screenshots.length < SCREENSHOT_LIMIT ? <label className="button secondary td-add">Add image<input type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={(e) => { void attach(e.target.files); e.target.value = ""; }} /></label> : null}
        {error ? <p role="alert">{error}</p> : null}
      </div>
    </>
  );
}

/** Watching, time, comments, history and templates for a saved item. Each of these saves at once. */
export function TaskExtras({ workspace, project, task, draft }) {
  const [comment, setComment] = useState(""), [time, setTime] = useState(""), [note, setNote] = useState(""), [tab, setTab] = useState("comments");
  const name = me(workspace), watching = (task.watchers || []).includes(name), people = (project.members || []).filter((n) => n !== name);
  const say = (result, done) => { setNote(result.ok ? done || "" : result.message); return result.ok; };
  const comments = [...(task.issueComments || [])].sort((a, b) => a.at - b.at), history = activityFor(project, task.id);
  const post = () => { if (say(commentOn(task.id, comment))) setComment(""); };
  return (
    <section className="td-extras" aria-label="Activity on this item">
      <div className="td-row">
        <button type="button" className="button secondary" aria-pressed={watching} onClick={() => say(watch(task.id))}>{watching ? "Watching" : "Watch"}</button>
        <span className="td-time"><span className="muted">{formatMinutes(loggedMinutes(task))} logged</span>
          <input aria-label="Time spent" placeholder="1h 30m" value={time} onChange={(e) => setTime(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (say(addTime(task.id, time))) setTime(""); } }} />
          <button type="button" className="button secondary" onClick={() => { if (say(addTime(task.id, time))) setTime(""); }}>Log time</button></span>
        <button type="button" className="button secondary" onClick={() => say(saveTemplate(project.id, { name: draft.title, title: draft.title, description: draft.description, type: draft.type, points: Number(draft.points) || 0, priority: draft.priority, labels: cleanLabels(draft.labels) }), "Saved as a template.")}>Save as template</button>
      </div>
      <p role="status" className="td-note">{note}</p>
      <div className="td-tabs" role="tablist" aria-label="Comments or history">
        {[["comments", `Comments (${comments.length})`], ["history", "History"]].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === "comments" ? <>
        <ul className="td-list">{comments.map((c) => <li key={c.id}><strong>{c.author}</strong> <small className="muted">{when(c.at)}</small><p className={mentions(c.name, name) ? "td-mentioned" : ""}>{c.name}</p></li>)}</ul>
        <textarea rows={2} maxLength={4000} aria-label="Comment" placeholder="Write a comment. Use @name to mention someone." value={comment} onChange={(e) => setComment(e.target.value)} />
        <div className="td-row">{people.map((n) => <button key={n} type="button" className="td-mention" onClick={() => setComment((c) => `${c}${c && !/\s$/.test(c) ? " " : ""}@${n} `)}>@{n}</button>)}
          <button type="button" className="button secondary td-post" disabled={!comment.trim()} onClick={post}>Comment</button></div>
      </> : <ul className="td-list">{history.length ? history.map((a) => <li key={a.id}><strong>{a.actor}</strong> {a.name} <small className="muted">{when(a.at)}</small></li>) : <li className="muted">No history yet.</li>}</ul>}
    </section>
  );
}

/** "When work reaches a status, do this." */
export function RulesForm({ workspace, project, statuses, onSave }) {
  const [rule, setRule] = useState({ when: statuses.at(-1).id, action: "priority", value: "Normal" });
  const rules = project.rules || [], people = projectAssignees(workspace, project.id).filter((n) => n !== "Unassigned");
  const words = (r) => `When work reaches ${statuses.find((s) => s.id === r.when)?.name || "a removed status"}: ${RULE_ACTIONS[r.action].toLowerCase()} ${r.value}`;
  const options = rule.action === "priority" ? PRIORITIES : rule.action === "assign" ? people : null;
  return (
    <form id="rules-form" className="classification-form" onSubmit={(e) => { e.preventDefault(); const value = (options && !options.includes(rule.value) ? options[0] : rule.value)?.trim(); if (value) onSave([...rules, { ...rule, value, id: crypto.randomUUID() }]); }}>
      {rules.length ? <ul className="type-manage">{rules.map((r) => <li key={r.id}><span>{words(r)}</span><button type="button" className="text-link danger" onClick={() => onSave(rules.filter((x) => x.id !== r.id))}>Remove</button></li>)}</ul> : <p className="muted">No rules yet.</p>}
      <label>When work reaches<select value={rule.when} onChange={(e) => setRule({ ...rule, when: e.target.value })}>{statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <div className="form-two"><label>Then<select value={rule.action} onChange={(e) => setRule({ ...rule, action: e.target.value, value: "" })}>{Object.entries(RULE_ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Value{options ? <select value={rule.value} onChange={(e) => setRule({ ...rule, value: e.target.value })}>{options.map((o) => <option key={o}>{o}</option>)}</select> : <input value={rule.value} maxLength={40} onChange={(e) => setRule({ ...rule, value: e.target.value })} />}</label></div>
      <button type="submit" className="button primary">Add rule</button>
    </form>
  );
}

/** Priority, labels and counts shown on a board card. */
export function CardDetails({ task }) {
  const priority = task.priority && task.priority !== "Normal" ? task.priority : "", comments = task.issueComments?.length || 0, minutes = loggedMinutes(task);
  if (!priority && !task.labels?.length && !comments && !minutes) return null;
  return (
    <span className="td-card">
      {priority ? <span className="td-priority" data-priority={priority}>{priority}</span> : null}
      {(task.labels || []).map((l) => <span key={l} className="td-label">{l}</span>)}
      {comments ? <span className="td-count">{comments} {comments === 1 ? "comment" : "comments"}</span> : null}
      {minutes ? <span className="td-count">{formatMinutes(minutes)}</span> : null}
    </span>
  );
}
export const peopleOn = (task) => assigneesOf(task);
