import {esc} from "../store.js";
import {shortcutReferences,resolveShortcut} from "./workspace-shortcuts.js";
import {rankCommands} from "./command-search.js";

/** Binds the global command palette and context-safe issue shortcut. @param {object} options Host callbacks. @param {Function} options.getState Current workspace. @param {Function} options.openDialog Opens native modal. @param {Function} options.onCommand Executes an explicit command. @returns {object} Palette open and cleanup functions. */
export function bindCommandPalette({getState,openDialog,onCommand}){
  let selected=0,results=[];
  /** Lists commands and searchable resources with current names and stable identities. @returns {Array<object>} Search candidates. */
  function entries(){const state=getState();return [
    {title:"Docs",label:"Navigation · Recent documents",command:"docs"},{title:"Create work item",label:"Command",command:"create-issue",shortcut:"Alt+Shift+C"},{title:"Account & settings",label:"Command",command:"settings"},
    {title:"Create project",label:"Command",command:"new-project"},{title:"Load demo workspace (all features, unlimited plan)",label:"Command",command:"demo"},{title:"Exit demo workspace",label:"Command",command:"demo-exit"},{title:"Toggle light or dark theme",label:"Command",command:"theme"},{title:"Import notes or work items",label:"Command",command:"import-files"},{title:"Project settings",label:"Command · Current project",command:"project-settings"},
    {title:"Home",label:"Navigation",command:"nav:home"},{title:"Projects",label:"Navigation",command:"nav:projects"},{title:"Insights",label:"Navigation",command:"nav:insights"},{title:"Chats",label:"Navigation",command:"nav:chats"},
    ...state.projects.map(item=>({title:item.name,label:"Project",kind:"project",id:item.id})),
    ...state.notes.map(item=>({title:(item.body.split("\n")[0]||item.author||"Empty note").slice(0,160),label:`Note · ${item.author}`,kind:"note",id:item.id})),
    ...state.tasks.map(item=>({title:item.title,label:`${item.key} · ${item.status}`,kind:"task",id:item.id})),
    ...state.directs.map(item=>({title:item.name,label:"Direct message",kind:"chat",id:item.id})),
    ...state.projects.map(item=>({title:item.name,label:"Project chat",kind:"chat",id:item.id}))];}
  /** Shows recent items before discovery commands when the query is empty. @returns {Array<object>} Initial keyboard destinations. */
  function initial(){const state=getState();const recent=shortcutReferences(state,"recent").slice(0,6).map(item=>{const resource=resolveShortcut(state,item);return {title:resource.title,label:`Recent · ${resource.subtitle}`,kind:item.kind,id:item.id};});return [...recent,...entries().filter(item=>item.command),...entries().filter(item=>item.kind==="project")];}
  /** Updates results and the active descendant without replacing the focused search input. @param {string} query Search phrase. */
  function paint(query){const target=document.querySelector("#global-results");if(!target)return;results=(query.trim()?rankCommands(entries(),query):initial()).slice(0,12);selected=Math.min(selected,Math.max(0,results.length-1));
    target.innerHTML=results.length?results.map((item,index)=>`<button type="button" role="option" id="command-option-${index}" aria-selected="${index===selected}" class="search-result" ${item.command?`data-palette-command="${item.command}"`:`data-action="search-result" data-kind="${item.kind}" data-id="${esc(item.id)}"`}><span><strong>${esc(item.title)}</strong><small>${esc(item.label)}</small></span>${item.shortcut?`<kbd>${esc(item.shortcut)}</kbd>`:'<span class="command-enter" aria-hidden="true">↵</span>'}</button>`).join(""):'<div class="command-empty"><strong>No matching items</strong><p>Try a project name, note, work item key, or teammate.</p></div>';
    document.querySelector("#command-result-count").textContent=`${results.length} ${results.length===1?"result":"results"}`;active();}
  /** Synchronizes arrow-key focus for assistive technology. */
  function active(){document.querySelectorAll("#global-results [role=option]").forEach((node,index)=>node.setAttribute("aria-selected",String(index===selected)));const input=document.querySelector("#global-query");if(input){if(results.length)input.setAttribute("aria-activedescendant",`command-option-${selected}`);else input.removeAttribute("aria-activedescendant");}}
  /** Opens a focused native dialog while retaining the document underneath it. */
  function open(){const modal=document.querySelector("#modal");if(modal.open)return;selected=0;openDialog("Search NOX Archive",'<label class="command-search-label" for="global-query">Search or jump to…<input id="global-query" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="global-results" type="search" maxlength="120" autocomplete="off" placeholder="Search projects, notes, people, work items…"></label><div id="global-results" role="listbox" aria-label="Workspace commands"></div><footer class="command-footer"><span id="command-result-count" role="status"></span><span><kbd>↑</kbd><kbd>↓</kbd> navigate <kbd>Enter</kbd> open <kbd>Esc</kbd> close</span></footer>');modal.classList.add("command-palette");paint("");document.querySelector("#global-query").focus();}
  /** Handles query changes for this one input only. @param {InputEvent} event Search typing. */
  function input(event){if(event.target.id==="global-query"){selected=0;paint(event.target.value);}}
  /** Runs palette-only actions while leaving normal resource routing to the host. @param {MouseEvent} event User choice. */
  function click(event){const target=event.target.closest?.("[data-palette-command]");if(target){event.preventDefault();document.querySelector("#modal").close();onCommand(target.dataset.paletteCommand);}}
  /** Provides global commands without intercepting typing, composition, or native editing shortcuts. @param {KeyboardEvent} event Keypress. */
  function key(event){if(event.isComposing||event.repeat)return;const modal=document.querySelector("#modal");
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){event.preventDefault();event.stopImmediatePropagation();if(modal.open&&modal.classList.contains("command-palette"))modal.close();else open();return;}
    if(event.target.id==="global-query"&&["ArrowDown","ArrowUp","Enter"].includes(event.key)){event.preventDefault();if(event.key==="Enter"){document.querySelector(`#command-option-${selected}`)?.click();return;}if(!results.length)return;selected=(selected+(event.key==="ArrowDown"?1:-1)+results.length)%results.length;active();document.querySelector(`#command-option-${selected}`)?.scrollIntoView({block:"nearest"});return;}
    if(event.key.toLowerCase()==="c"&&!event.ctrlKey&&!event.metaKey&&event.altKey&&event.shiftKey&&!modal.open&&!document.querySelector(":popover-open")&&!event.target.closest?.("input,textarea,select,[contenteditable=true]")){event.preventDefault();onCommand("create-issue");}
  }
  document.addEventListener("input",input);document.addEventListener("click",click);document.addEventListener("keydown",key,true);
  return {open,cleanup:()=>{document.removeEventListener("input",input);document.removeEventListener("click",click);document.removeEventListener("keydown",key,true);}};
}

