import {documentScope} from "./personal-documents.js";
import {breadcrumbs} from "./breadcrumbs.js";
import { esc, initials, totals, statuses } from "../store.js";
import { icon } from "../icons.js";
import {shortcutReferences} from "./workspace-shortcuts.js";
import {projectIcon} from "./project-create-data.js";
/** Renders a status indicator that does not depend on color alone. @param {string} status Workflow state. @returns {string} HTML. */
export function statusIcon(status) {
  const symbols = {
    "Not started": "○",
    "In progress": "◔",
    "In review": "◈",
    Done: "✓",
  };
  return `<span class="status-symbol status-${statuses.indexOf(status)}" aria-label="${esc(status)}">${symbols[status]}</span>`;
}
/** Renders an issue list row. @param {object} task Issue. @param {object} state Workspace. @returns {string} HTML. */
export function taskRow(task, state) {
  const project = state.projects.find((p) => p.id === task.project);
  return `<button class="task-row" data-action="edit-task" data-id="${task.id}">${statusIcon(task.status)}<span class="task-title">${esc(task.title)}<small>${esc(project?.name)} · ${esc(task.type)}</small></span><span class="pill subtle">${task.points} pts</span><span class="avatar tiny ${task.assignee === "You" ? "mine" : "peach"}" title="${esc(task.assignee)}">${initials(task.assignee)}</span></button>`;
}
/** Renders a project card. @param {object} project Project. @param {object} state Workspace. @returns {string} HTML. */
export function projectCard(project, state) {
  const tasks = state.tasks.filter((t) => t.project === project.id),
    t = totals(tasks);
  return `<div class="project-card-shell"><button class="project-card" data-import-project="${esc(project.id)}" data-action="open-project" data-id="${project.id}"><div class="project-card-top">${projectIcon(project)}<span class="pill">${tasks.filter((t) => t.status !== "Done").length} open</span></div><h3>${esc(project.name)}</h3><p>${esc(project.description)}</p><progress class="project-progress" max="100" value="${t.percent}" aria-label="${esc(project.name)} progress"></progress><div class="project-card-bottom"><span class="avatar-stack">${project.members
    .slice(0, 3)
    .map(
      (m, i) =>
        `<span class="avatar tiny ${["mine", "peach", "blue"][i]}">${initials(m)}</span>`,
    )
    .join("")}</span><span>${t.percent}% complete</span></div></button><button class="item-star project-card-star" data-action="toggle-star" data-kind="project" data-id="${esc(project.id)}" aria-label="${state.starred?.some(item=>item.kind==="project"&&item.id===project.id)?"Unstar":"Star"} ${esc(project.name)}" aria-pressed="${!!state.starred?.some(item=>item.kind==="project"&&item.id===project.id)}" title="Star project">${icon("star")}</button></div>`;
}
/** Renders the personal overview. @param {object} state Workspace. @returns {string} HTML. */
export function home(state) {
  if (!state.projects.length && !state.notes.length) return firstWorkspace();
  const points = totals(state.tasks);
  const mine = state.tasks.filter(task => task.assignee === "You" && task.status !== "Done");
  const recent=shortcutReferences(state,"recent");
  const recentProjects=recent.filter(item=>item.kind==="project").map(item=>state.projects.find(project=>project.id===item.id));
  const recentNotes=recent.filter(item=>item.kind==="note").map(item=>state.notes.find(note=>note.id===item.id));
  return `<section class="page-heading">${breadcrumbs([{label:"Workspace",href:"#home"},{label:"Home"}],"eyebrow")}<div class="heading-row"><div><h1>Your projects</h1><p>Pick up your work, documents and conversations.</p></div><button class="button primary" data-action="new-project">${icon("plus")} Create project</button></div></section>
  <nav class="home-tabs" aria-label="Workspace shortcuts"><a href="#home" aria-current="page">Overview</a><a href="#projects">Projects</a><a href="#docs">Docs</a><a href="#chats">Conversations</a></nav>
  <dl class="summary-strip" aria-label="Workspace summary"><div><dt>Projects</dt><dd>${state.projects.length}</dd></div><div><dt>Assigned to you</dt><dd>${mine.length}</dd></div><div><dt>Story points completed</dt><dd>${points.done} / ${points.total}</dd></div></dl>
  <section class="section-block"><div class="section-heading"><h2>${recentProjects.length?"Recent projects":"Projects"}</h2><a href="#projects">View all projects</a></div><div class="project-grid">${(recentProjects.length?recentProjects:state.projects).slice(0,3).map(p => projectCard(p,state)).join("")}</div></section>
  <div class="home-lower"><section class="panel"><div class="section-heading"><h2>Assigned to you</h2><a href="#projects">Browse projects</a></div>${mine.slice(0,5).map(task => taskRow(task,state)).join("") || '<p class="empty-small">No open assignments.</p>'}</section>
  <section class="panel"><div class="section-heading"><h2>${recentNotes.length?"Recent documents":"Documents"}</h2><a href="#docs">View all documents</a></div>${(recentNotes.length?recentNotes:state.notes).slice(0,4).map(note => `<button class="note-link" data-action="open-note" data-id="${note.id}"><span class="note-symbol">${icon("note")}</span><span><strong>${esc(note.body.split("\n")[0] || "Empty note")}</strong><small>${esc(note.author)} · ${esc(documentScope(state,note))}</small></span></button>`).join("")}</section></div>`;
}
/** Introduces an empty workspace with one concrete next step instead of empty metrics and panels. @returns {string} Accessible first-use overview. */
function firstWorkspace() {
  return `<section class="page-heading">${breadcrumbs([{label:"Workspace",href:"#home"},{label:"Home"}],"eyebrow")}<h1>A clear place for the work ahead.</h1><p>Documents, tasks and conversations in one calm workspace.</p></section>
  <section class="nox-first-workspace" aria-labelledby="nox-start-title"><div class="nox-start-heading"><img src="./mark.svg" width="48" height="48" alt=""><div><p class="nox-parent">NOX ARCHIVE · THE NOX PROJECTS</p><h2 id="nox-start-title">Start with your first project.</h2><p>Bring your documents, tasks and team into one place.</p></div></div><div class="nox-start-features"><div>${icon("note")}<strong>Keep the context</strong><p>Write, import and discuss documents.</p></div><div>${icon("work")}<strong>Move work forward</strong><p>Plan tasks, sprints and priorities.</p></div><div>${icon("chats")}<strong>Stay connected</strong><p>Sign in to bring your team together.</p></div></div><div class="nox-start-actions"><button type="button" class="button primary" data-action="new-project">${icon("plus")} Create project</button><a class="button secondary" href="#docs">Open documents</a><button type="button" class="button secondary" data-action="load-demo">Try the demo workspace</button></div><p class="nox-demo-hint">The demo fills this device with sample projects, sprints, notes and chats, and unlocks every plan limit for testing.</p></section>`;
}
/** Renders the searchable project directory. @param {object} state Workspace. @param {string} query Search. @returns {string} HTML. */
export function projects(state, query = "") {
  return `<section class="page-heading">${breadcrumbs([{label:"Home",href:"#home"},{label:"Projects"}],"eyebrow")}<div class="heading-row"><div><h1>Projects</h1><p>Browse your team’s workspaces, documents and conversations.</p></div><button class="button primary" data-action="new-project">${icon("plus")} Create project</button></div></section><label class="search-field">${icon("search")}<input type="search" id="project-search" placeholder="Find a project" value="${esc(query)}" aria-label="Find a project"></label><div class="project-grid project-directory">${
    state.projects
      .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
      .map((p) => projectCard(p, state))
      .join("") ||
    '<div class="empty-state"><h2>No matching projects</h2><p>Try another name, or create a new project.</p></div>'
  }</div>`;
}



