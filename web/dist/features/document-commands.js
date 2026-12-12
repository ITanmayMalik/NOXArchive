import {esc} from "../store.js";
const commands=[['p','Paragraph','Plain text'],['h1','Title','Large heading'],['h2','Heading','Section heading'],['h3','Subheading','Small heading'],['bullets','Bulleted list','Unordered list'],['numbers','Numbered list','Ordered list'],['blockquote','Quote','Quoted passage']];

/** Adds real slash commands and progressive block actions without inserting controls into saved rich text. @param {object} options Editor callbacks. @param {Element} options.root Document screen. @param {Element} options.editor Editable body. @param {object} options.note Note data. @param {Function} options.getRange Current selection. @param {Function} options.selectRange Restores a range. @param {Function} options.command Rich formatting command. @param {Function} options.paragraph Safe block conversion. @param {Function} options.changed Records editing history. @param {Function} options.saveNow Flushes local persistence. @param {Function} options.onStatus Announces status and Undo. @returns {Function} Removes all controls and listeners. */
export function bindDocumentCommands({root,editor,note,getRange,selectRange,command,paragraph,changed,saveNow,onStatus}){
  const controller=new AbortController(),signal=controller.signal,menu=document.createElement("div");
  menu.className="doc-block-menu";menu.setAttribute("popover","auto");menu.setAttribute("aria-label","Document block commands");menu.setAttribute("role","menu");
  document.body.append(menu);
  let slash=null,query="",active=0,filtered=commands;
  /** Positions floating controls without changing text layout. */
  function position(){if(menu.matches(":popover-open")){const range=getRange(),rect=range.getBoundingClientRect(),fallback=editor.getBoundingClientRect();menu.style.setProperty("--block-menu-left",`${Math.max(12,Math.min(rect.x||fallback.x,innerWidth-284))}px`);menu.style.setProperty("--block-menu-top",`${Math.max(12,Math.min((rect.bottom||fallback.top)+8,innerHeight-menu.offsetHeight-12))}px`);}}
  /** Renders only actionable formatting commands for the current slash query. */
  function paint(){filtered=commands.filter(item=>`${item[1]} ${item[2]}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(b[1].toLowerCase().startsWith(query.toLowerCase()))-Number(a[1].toLowerCase().startsWith(query.toLowerCase())));active=Math.min(active,Math.max(0,filtered.length-1));menu.innerHTML='<div class="doc-block-menu-heading">Insert a block <kbd>/</kbd></div>'+ (filtered.length?filtered.map((item,index)=>`<button type="button" role="menuitem" data-block-command="${item[0]}" class="${index===active?'selected':''}"><strong>${esc(item[1])}</strong><small>${esc(item[2])}</small></button>`).join(""):'<p role="status">No commands found. Escape keeps your text.</p>');position();}
  /** Selects the literal slash text after editing the command query. */
  function slashCaret(){if(!slash?.isConnected)return;const range=document.createRange();range.setStart(slash,slash.length);range.collapse(true);selectRange(range);}
  /** Applies a selected command, removing only its literal slash/query text. @param {string} action Supported block command. */
  function choose(action){if(!commands.some(item=>item[0]===action))return;if(slash?.isConnected){const range=document.createRange();range.selectNode(slash);range.deleteContents();range.collapse(true);slash=null;selectRange(range);}menu.hidePopover();if(["p","h1","h2","h3","blockquote"].includes(action))paragraph(action);else command(action);changed();}
  /** Opens block commands only at an empty paragraph or fresh insertion point, retaining literal input on cancel. @param {KeyboardEvent} event Native typing. */
  function keyed(event){if(event.isComposing)return;if(menu.matches(":popover-open")&&(event.ctrlKey||event.metaKey)){menu.hidePopover();slash=null;return;}if(menu.matches(":popover-open")&&editor.contains(event.target)){
      if(event.key==="Escape"){event.preventDefault();menu.hidePopover();slash=null;return;}
      if(["ArrowDown","ArrowUp","Enter"].includes(event.key)){event.preventDefault();if(event.key==="Enter"){if(filtered[active])choose(filtered[active][0]);else{document.dispatchEvent(new CustomEvent("bulletin:invalid-action",{detail:{element:editor,message:"Unknown block command. Choose a listed command or Escape to keep your text."}}));}return;}if(filtered.length){active=(active+(event.key==="ArrowDown"?1:-1)+filtered.length)%filtered.length;paint();}return;}
      if(slash?.isConnected&&(event.key==="Backspace"||event.key.length===1)&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();if(event.key==="Backspace"){if(!query){slash.remove();slash=null;menu.hidePopover();changed();return;}query=query.slice(0,-1);}else if(query.length<30)query+=event.key;slash.data="/"+query;slashCaret();active=0;changed();paint();return;}
    }
    if(event.key!=="/"||event.ctrlKey||event.metaKey||event.altKey||!editor.contains(event.target))return;
    const selected=getRange(),parent=selected.startContainer.nodeType===1?selected.startContainer:selected.startContainer.parentElement,target=parent.closest("p,h1,h2,h3,li,blockquote");
    if(!selected.collapsed||(target?target.textContent.trim():editor.textContent.trim()))return;
    event.preventDefault();slash=document.createTextNode("/");selected.insertNode(slash);query="";active=0;slashCaret();changed();paint();menu.showPopover();position();
  }
  /** Applies an explicitly selected slash command. @param {MouseEvent} event Command activation. */
  function clicked(event){const choice=event.target.closest?.("[data-block-command]");if(choice){event.preventDefault();choose(choice.dataset.blockCommand);}}
  /** Preserves the document range when the user presses floating controls. @param {MouseEvent} event Pointer press. */
  function pointer(event){if(event.target.closest?.(".doc-block-menu"))event.preventDefault();}
  editor.addEventListener("keydown",keyed,{signal});document.addEventListener("click",clicked,{signal});document.addEventListener("mousedown",pointer,{signal});window.addEventListener("resize",position,{signal});position();
  return ()=>{controller.abort();menu.remove();};
}



