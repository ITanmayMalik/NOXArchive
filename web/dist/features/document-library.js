import {noteActionsButton} from "./notes/note-management-view.js";
import {esc} from "../store.js";
import {icon} from "../icons.js";
import {breadcrumbs} from "./breadcrumbs.js";
import {documentScope} from "./personal-documents.js";

/** Orders all documents by actual recent visits, retaining unopened notes for discovery. @param {object} state Workspace. @param {string} query Search text. @returns {Array<object>} Safe ordered note records and recent flags. */
export function libraryDocuments(state,query=""){
  const visits=new Map((state.recent||[]).filter(item=>item.kind==="note").map(item=>[item.id,Number(item.openedAt)||0]));
  const search=String(query).toLocaleLowerCase();
  return state.notes.map(note=>({...note,visited:visits.get(note.id)||0,projectName:documentScope(state,note)})).filter(note=>`${note.author} ${note.body} ${note.projectName}`.toLocaleLowerCase().includes(search)).sort((a,b)=>b.visited-a.visited);
}

/** Renders the workspace Docs destination with recent visits and searchable project attribution. @param {object} state Workspace. @param {string} query Search text. @returns {string} Document library. */
export function documentLibrary(state,query=""){
  const notes=libraryDocuments(state,query);
  return `${breadcrumbs([{label:"Home",href:"#home"},{label:"Docs"}])}<header class="page-heading"><div class="heading-row"><div><h1>Docs</h1><p>Personal and project documents, together.</p></div><div class="document-library-actions"><button class="button secondary" data-action="import-files">${icon("download")} Import</button><button class="button primary" data-action="new-note">${icon("plus")} New document</button></div></div></header><label class="search-field">${icon("search")}<input id="docs-search" type="search" value="${esc(query)}" maxlength="120" placeholder="Find a document" aria-label="Search documents"></label><section class="document-library-list" aria-label="Documents">${notes.map(note=>`<article><button data-action="open-note" data-id="${esc(note.id)}">${icon("note")}<span><strong>${esc(note.body?.split("\n").find(line=>line.trim())||note.author||"Empty document")}</strong><small>${esc(note.author||"You")}${note.visited?" · Recently opened":""}</small></span></button>${note.project?`<a href="#project/${encodeURIComponent(note.project)}/docs">${esc(note.projectName)}</a>`:'<span class="document-personal-scope">Personal</span>'}${noteActionsButton(note)}</article>`).join("")||'<div class="empty-state"><h2>No documents yet</h2><p>Create a personal document here. A project is optional.</p><button class="button secondary" data-action="new-note">Create a document</button></div>'}</section>`;
}
